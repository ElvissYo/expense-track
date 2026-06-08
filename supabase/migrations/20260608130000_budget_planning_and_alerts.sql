-- Budget planning, planned expenses, and Telegram alert deduplication.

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
