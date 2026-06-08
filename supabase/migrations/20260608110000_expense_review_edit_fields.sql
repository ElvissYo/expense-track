-- Dashboard expense review/edit support.
-- Safe to run on existing databases; current schema.sql already includes these fields.

alter table public.expenses
  add column if not exists review_notes text,
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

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

drop trigger if exists expenses_set_updated_at on public.expenses;
create trigger expenses_set_updated_at
before update on public.expenses
for each row execute procedure public.set_updated_at();
