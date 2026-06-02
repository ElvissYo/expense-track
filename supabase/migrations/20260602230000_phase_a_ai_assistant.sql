-- Phase A: shared AI assistant foundation, pending actions, and monthly budgets.
-- Run this migration once for an existing Expense Tracker database.

alter type public.expense_source add value if not exists 'telegram_ai';
alter type public.expense_source add value if not exists 'whatsapp_ai';
alter type public.expense_input_type add value if not exists 'whatsapp_text';

do $$ begin
  create type public.ai_channel as enum ('telegram', 'whatsapp');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.ai_action_type as enum (
    'create_expense',
    'create_expense_many',
    'update_expense',
    'delete_expense',
    'confirm_expense',
    'ignore_expense',
    'list_expenses',
    'analytics_query',
    'create_or_update_budget',
    'delete_budget',
    'budget_query',
    'send_daily_summary',
    'send_weekly_summary',
    'generate_financial_insight',
    'ask_clarification',
    'no_action'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.ai_pending_action_status as enum (
    'pending',
    'confirmed',
    'cancelled',
    'expired',
    'applied',
    'failed'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.ai_action_log_status as enum (
    'proposed',
    'pending_confirmation',
    'applied',
    'cancelled',
    'failed',
    'clarification',
    'no_action'
  );
exception
  when duplicate_object then null;
end $$;

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel public.ai_channel not null,
  chat_id text not null,
  external_message_id text,
  role text not null check (role in ('user', 'assistant')),
  message_text text not null check (char_length(message_text) between 1 and 5000),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists ai_conversations_external_message_unique
  on public.ai_conversations (user_id, channel, chat_id, external_message_id, role)
  where external_message_id is not null;

create index if not exists ai_conversations_chat_created_at_idx
  on public.ai_conversations (user_id, channel, chat_id, created_at desc);

create table if not exists public.ai_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel public.ai_channel not null,
  chat_id text not null,
  action_type public.ai_action_type not null,
  proposed_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(proposed_payload) = 'object'),
  matched_expense_ids uuid[] not null default '{}'::uuid[],
  status public.ai_pending_action_status not null default 'pending',
  expires_at timestamptz not null default (timezone('utc', now()) + interval '30 minutes'),
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists ai_pending_actions_chat_status_created_at_idx
  on public.ai_pending_actions (user_id, channel, chat_id, status, created_at desc);

create table if not exists public.ai_action_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  pending_action_id uuid references public.ai_pending_actions(id) on delete set null,
  channel public.ai_channel not null,
  chat_id text not null,
  action_type public.ai_action_type not null,
  status public.ai_action_log_status not null,
  ai_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(ai_payload) = 'object'),
  result_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(result_payload) = 'object'),
  model text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists ai_action_logs_user_created_at_idx
  on public.ai_action_logs (user_id, created_at desc);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  month date not null check (date_trunc('month', month)::date = month),
  limit_amount numeric(14, 2) not null check (limit_amount > 0),
  currency varchar(3) not null default 'IDR' check (currency ~ '^[A-Z]{3}$'),
  alert_threshold numeric(4, 3) not null default 0.8 check (alert_threshold > 0 and alert_threshold <= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, category_id, month)
);

create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month);

create table if not exists public.summary_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel public.ai_channel not null,
  chat_id text not null,
  daily_enabled boolean not null default false,
  weekly_enabled boolean not null default false,
  daily_time text not null default '20:00' check (daily_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  weekly_day text not null default 'sunday' check (
    weekly_day in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
  ),
  timezone text not null default 'Asia/Jakarta',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, channel, chat_id)
);

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel public.ai_channel not null,
  chat_id text not null,
  notification_type text not null check (
    notification_type in ('daily_summary', 'weekly_summary', 'budget_warning')
  ),
  status text not null check (status in ('pending', 'sent', 'failed')),
  message text not null,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists notification_logs_user_created_at_idx
  on public.notification_logs (user_id, created_at desc);

create or replace function public.ensure_budget_category_access()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.categories
    where id = new.category_id
      and (user_id is null or user_id = new.user_id)
  ) then
    raise exception 'Budget category is not available to this user';
  end if;
  return new;
end;
$$;

drop trigger if exists budgets_validate_category on public.budgets;
create trigger budgets_validate_category
before insert or update of category_id, user_id on public.budgets
for each row execute procedure public.ensure_budget_category_access();

drop trigger if exists ai_pending_actions_set_updated_at on public.ai_pending_actions;
create trigger ai_pending_actions_set_updated_at
before update on public.ai_pending_actions
for each row execute procedure public.set_updated_at();

drop trigger if exists budgets_set_updated_at on public.budgets;
create trigger budgets_set_updated_at
before update on public.budgets
for each row execute procedure public.set_updated_at();

drop trigger if exists summary_preferences_set_updated_at on public.summary_preferences;
create trigger summary_preferences_set_updated_at
before update on public.summary_preferences
for each row execute procedure public.set_updated_at();

alter table public.ai_conversations enable row level security;
alter table public.ai_pending_actions enable row level security;
alter table public.ai_action_logs enable row level security;
alter table public.budgets enable row level security;
alter table public.summary_preferences enable row level security;
alter table public.notification_logs enable row level security;

drop policy if exists "Users can view own AI conversations" on public.ai_conversations;
create policy "Users can view own AI conversations"
on public.ai_conversations for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own pending AI actions" on public.ai_pending_actions;
create policy "Users can view own pending AI actions"
on public.ai_pending_actions for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own AI action logs" on public.ai_action_logs;
create policy "Users can view own AI action logs"
on public.ai_action_logs for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own budgets" on public.budgets;
create policy "Users can view own budgets"
on public.budgets for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own budgets" on public.budgets;
create policy "Users can create own budgets"
on public.budgets for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own budgets" on public.budgets;
create policy "Users can update own budgets"
on public.budgets for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own budgets" on public.budgets;
create policy "Users can delete own budgets"
on public.budgets for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own summary preferences" on public.summary_preferences;
create policy "Users can view own summary preferences"
on public.summary_preferences for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own summary preferences" on public.summary_preferences;
create policy "Users can create own summary preferences"
on public.summary_preferences for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own summary preferences" on public.summary_preferences;
create policy "Users can update own summary preferences"
on public.summary_preferences for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own summary preferences" on public.summary_preferences;
create policy "Users can delete own summary preferences"
on public.summary_preferences for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own notification logs" on public.notification_logs;
create policy "Users can view own notification logs"
on public.notification_logs for select
to authenticated
using ((select auth.uid()) = user_id);
