-- Expense Tracker database schema
-- Run this file in the Supabase SQL Editor before starting the app.

create extension if not exists pgcrypto;

do $$ begin
  create type public.expense_source as enum (
    'manual',
    'telegram_command',
    'telegram_nlp',
    'telegram_receipt_ocr',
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
    'needs_review',
    'failed'
  );
exception
  when duplicate_object then null;
end $$;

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
  parsed_items jsonb not null default '[]'::jsonb,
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
