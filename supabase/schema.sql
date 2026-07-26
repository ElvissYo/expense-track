-- Expense Tracker database schema
-- Run this file in the Supabase SQL Editor before starting the app.

create extension if not exists pgcrypto;

do $$ begin
  create type public.expense_source as enum (
    'manual',
    'telegram_command',
    'telegram_nlp',
    'telegram_ai',
    'telegram_receipt_ocr',
    'whatsapp_ai',
    'gmail'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.expense_status as enum (
    'confirmed',
    'needs_review',
    'ignored',
    'ocr_failed',
    'parser_failed'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.expense_input_type as enum (
    'manual_form',
    'telegram_command',
    'telegram_text',
    'telegram_photo',
    'gmail_email'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.import_status as enum (
    'received',
    'imported',
    'skipped_duplicate',
    'skipped_not_receipt',
    'needs_review',
    'failed'
  );
exception
  when duplicate_object then null;
end $$;

-- Idempotent migration for databases created before 'skipped_not_receipt'
-- existed. Safe to re-run: adds the value only when it is missing.
alter type public.import_status add value if not exists 'skipped_not_receipt';

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null,
  color text not null default '#64748b',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint categories_slug_format check (slug ~ '^[a-z0-9-]+$'),
  constraint categories_color_format check (color ~ '^#[0-9a-fA-F]{6}$')
);

create unique index if not exists categories_global_slug_unique
  on public.categories (slug)
  where user_id is null;

create unique index if not exists categories_user_slug_unique
  on public.categories (user_id, slug)
  where user_id is not null;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2),
  currency varchar(3) not null default 'IDR',
  merchant text,
  category_id uuid references public.categories(id) on delete set null,
  description text,
  source public.expense_source not null default 'manual',
  status public.expense_status not null default 'confirmed',
  transaction_date date not null default current_date,
  raw_text text,
  external_id text,
  parser_confidence numeric(4, 3),
  parsed_items jsonb default '[]'::jsonb,
  ai_model text,
  ai_provider text,
  attachment_url text,
  original_input_type public.expense_input_type not null default 'manual_form',
  review_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint expenses_amount_positive check (amount is null or amount > 0),
  constraint expenses_required_amount check (
    amount is not null or status in ('ignored', 'ocr_failed', 'parser_failed')
  ),
  constraint expenses_currency_format check (currency ~ '^[A-Z]{3}$'),
  constraint expenses_parser_confidence_range check (
    parser_confidence is null or parser_confidence between 0 and 1
  ),
  constraint expenses_parsed_items_array check (jsonb_typeof(parsed_items) = 'array')
);

create index if not exists expenses_user_transaction_date_idx
  on public.expenses (user_id, transaction_date desc);

create index if not exists expenses_user_status_idx
  on public.expenses (user_id, status);

create unique index if not exists expenses_external_id_unique
  on public.expenses (user_id, source, external_id)
  where external_id is not null;

alter table public.expenses alter column amount drop not null;

alter table public.expenses
  drop constraint if exists expenses_amount_positive;

alter table public.expenses
  add constraint expenses_amount_positive check (amount is null or amount > 0);

alter table public.expenses
  drop constraint if exists expenses_required_amount;

alter table public.expenses
  add constraint expenses_required_amount check (
    amount is not null or status in ('ignored', 'ocr_failed', 'parser_failed')
  );

create table if not exists public.telegram_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  telegram_user_id bigint not null unique,
  telegram_chat_id bigint,
  username text,
  is_allowed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.import_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source public.expense_source not null,
  status public.import_status not null default 'received',
  external_id text,
  expense_id uuid references public.expenses(id) on delete set null,
  message text,
  raw_text text,
  parsed_output jsonb,
  raw_payload jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists import_logs_user_created_at_idx
  on public.import_logs (user_id, created_at desc);

create unique index if not exists import_logs_source_external_id_unique
  on public.import_logs (user_id, source, external_id)
  where external_id is not null;

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, key)
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at
before update on public.categories
for each row execute procedure public.set_updated_at();

drop trigger if exists expenses_set_updated_at on public.expenses;
create trigger expenses_set_updated_at
before update on public.expenses
for each row execute procedure public.set_updated_at();

drop trigger if exists telegram_users_set_updated_at on public.telegram_users;
create trigger telegram_users_set_updated_at
before update on public.telegram_users
for each row execute procedure public.set_updated_at();

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
before update on public.app_settings
for each row execute procedure public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update of email on auth.users
for each row execute procedure public.handle_new_user();

insert into public.profiles (id, email, display_name)
select
  id,
  email,
  coalesce(raw_user_meta_data ->> 'display_name', raw_user_meta_data ->> 'full_name')
from auth.users
on conflict (id) do update set email = excluded.email;

insert into public.categories (name, slug, color)
select seed.name, seed.slug, seed.color
from (
  values
    ('Food & Beverage', 'food-beverage', '#f97316'),
    ('Transport', 'transport', '#3b82f6'),
    ('Shopping', 'shopping', '#ec4899'),
    ('Bills', 'bills', '#eab308'),
    ('Subscription', 'subscription', '#8b5cf6'),
    ('Health', 'health', '#10b981'),
    ('Education', 'education', '#06b6d4'),
    ('Entertainment', 'entertainment', '#ef4444'),
    ('Transfer', 'transfer', '#64748b'),
    ('Other', 'other', '#94a3b8')
) as seed(name, slug, color)
where not exists (
  select 1 from public.categories category
  where category.user_id is null and category.slug = seed.slug
);

create or replace function public.ensure_expense_category_access()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1
    from public.categories
    where id = new.category_id
      and (user_id is null or user_id = new.user_id)
  ) then
    raise exception 'Expense category is not available to this user';
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_validate_category on public.expenses;
create trigger expenses_validate_category
before insert or update of category_id, user_id on public.expenses
for each row execute procedure public.ensure_expense_category_access();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.telegram_users enable row level security;
alter table public.import_logs enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Users can view shared and own categories" on public.categories;
create policy "Users can view shared and own categories"
on public.categories for select
to authenticated
using (user_id is null or (select auth.uid()) = user_id);

drop policy if exists "Users can create own categories" on public.categories;
create policy "Users can create own categories"
on public.categories for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own categories" on public.categories;
create policy "Users can update own categories"
on public.categories for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own categories" on public.categories;
create policy "Users can delete own categories"
on public.categories for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own expenses" on public.expenses;
create policy "Users can view own expenses"
on public.expenses for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own expenses" on public.expenses;
create policy "Users can create own expenses"
on public.expenses for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own expenses" on public.expenses;
create policy "Users can update own expenses"
on public.expenses for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own expenses" on public.expenses;
create policy "Users can delete own expenses"
on public.expenses for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own telegram link" on public.telegram_users;
create policy "Users can view own telegram link"
on public.telegram_users for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own import logs" on public.import_logs;
create policy "Users can view own import logs"
on public.import_logs for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own settings" on public.app_settings;
create policy "Users can view own settings"
on public.app_settings for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own settings" on public.app_settings;
create policy "Users can create own settings"
on public.app_settings for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own settings" on public.app_settings;
create policy "Users can update own settings"
on public.app_settings for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own settings" on public.app_settings;
create policy "Users can delete own settings"
on public.app_settings for delete
to authenticated
using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do update set public = false;

drop policy if exists "Users can view own receipts" on storage.objects;
create policy "Users can view own receipts"
on storage.objects for select
to authenticated
using (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can upload own receipts" on storage.objects;
create policy "Users can upload own receipts"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can delete own receipts" on storage.objects;
create policy "Users can delete own receipts"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Phase A: shared AI assistant foundation, pending actions, and monthly budgets.
-- Existing projects should run supabase/migrations/20260602230000_phase_a_ai_assistant.sql.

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

-- Budget planning, planned expenses, and Telegram alert deduplication.
-- Existing projects should run:
-- supabase/migrations/20260608130000_budget_planning_and_alerts.sql

create table if not exists public.budget_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  amount numeric(14, 2) not null check (amount > 0),
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  period_type text not null default 'monthly' check (period_type = 'monthly'),
  alert_threshold_percent integer not null default 80 check (
    alert_threshold_percent between 1 and 100
  ),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists budget_plans_user_category_period_unique
  on public.budget_plans (user_id, category_id, month, year)
  where category_id is not null;

create unique index if not exists budget_plans_user_global_period_unique
  on public.budget_plans (user_id, month, year)
  where category_id is null;

create index if not exists budget_plans_user_period_idx
  on public.budget_plans (user_id, year, month);

create table if not exists public.planned_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  planned_amount numeric(14, 2) not null check (planned_amount > 0),
  category_id uuid references public.categories(id) on delete set null,
  planned_date date not null,
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  status text not null default 'planned' check (
    status in ('planned', 'completed', 'cancelled')
  ),
  linked_expense_id uuid references public.expenses(id) on delete set null,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists planned_expenses_user_date_idx
  on public.planned_expenses (user_id, planned_date);

create index if not exists planned_expenses_user_period_idx
  on public.planned_expenses (user_id, year, month);

create table if not exists public.budget_alert_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  budget_id uuid references public.budget_plans(id) on delete cascade,
  planned_expense_id uuid references public.planned_expenses(id) on delete cascade,
  alert_type text not null check (
    alert_type in (
      'threshold_warning',
      'over_budget',
      'planned_due_today',
      'planned_due_tomorrow'
    )
  ),
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  sent_to_telegram_chat_id text not null,
  message text not null,
  sent_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  constraint budget_alert_logs_target_check check (
    (budget_id is not null and planned_expense_id is null)
    or (budget_id is null and planned_expense_id is not null)
  )
);

create index if not exists budget_alert_logs_user_period_type_idx
  on public.budget_alert_logs (user_id, year, month, alert_type);

create unique index if not exists budget_alert_logs_budget_dedupe_unique
  on public.budget_alert_logs (budget_id, alert_type, month, year)
  where budget_id is not null;

create unique index if not exists budget_alert_logs_planned_dedupe_unique
  on public.budget_alert_logs (planned_expense_id, alert_type)
  where planned_expense_id is not null;

drop trigger if exists budget_plans_set_updated_at on public.budget_plans;
create trigger budget_plans_set_updated_at
before update on public.budget_plans
for each row execute procedure public.set_updated_at();

drop trigger if exists planned_expenses_set_updated_at on public.planned_expenses;
create trigger planned_expenses_set_updated_at
before update on public.planned_expenses
for each row execute procedure public.set_updated_at();

drop trigger if exists budget_plans_validate_category on public.budget_plans;
create trigger budget_plans_validate_category
before insert or update of category_id, user_id on public.budget_plans
for each row execute procedure public.ensure_expense_category_access();

drop trigger if exists planned_expenses_validate_category on public.planned_expenses;
create trigger planned_expenses_validate_category
before insert or update of category_id, user_id on public.planned_expenses
for each row execute procedure public.ensure_expense_category_access();

alter table public.budget_plans enable row level security;
alter table public.planned_expenses enable row level security;
alter table public.budget_alert_logs enable row level security;

drop policy if exists "Users can view own budget plans" on public.budget_plans;
create policy "Users can view own budget plans"
on public.budget_plans for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own budget plans" on public.budget_plans;
create policy "Users can create own budget plans"
on public.budget_plans for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own budget plans" on public.budget_plans;
create policy "Users can update own budget plans"
on public.budget_plans for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own budget plans" on public.budget_plans;
create policy "Users can delete own budget plans"
on public.budget_plans for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own planned expenses" on public.planned_expenses;
create policy "Users can view own planned expenses"
on public.planned_expenses for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own planned expenses" on public.planned_expenses;
create policy "Users can create own planned expenses"
on public.planned_expenses for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own planned expenses" on public.planned_expenses;
create policy "Users can update own planned expenses"
on public.planned_expenses for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own planned expenses" on public.planned_expenses;
create policy "Users can delete own planned expenses"
on public.planned_expenses for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view own budget alerts" on public.budget_alert_logs;
create policy "Users can view own budget alerts"
on public.budget_alert_logs for select
to authenticated
using ((select auth.uid()) = user_id);
