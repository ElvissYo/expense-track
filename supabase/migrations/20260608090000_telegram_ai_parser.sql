-- Telegram AI expense parser metadata and import audit fields.
-- Run this migration once for an existing Expense Tracker database.

alter type public.expense_source add value if not exists 'telegram_ai';

alter table public.expenses
  add column if not exists ai_model text,
  add column if not exists ai_provider text,
  add column if not exists parser_confidence numeric(4, 3),
  add column if not exists parsed_items jsonb default '[]'::jsonb,
  add column if not exists raw_text text;

alter table public.expenses
  alter column parsed_items drop not null;

alter table public.expenses
  drop constraint if exists expenses_parser_confidence_range;

alter table public.expenses
  add constraint expenses_parser_confidence_range check (
    parser_confidence is null or parser_confidence between 0 and 1
  );

alter table public.expenses
  drop constraint if exists expenses_parsed_items_array;

alter table public.expenses
  add constraint expenses_parsed_items_array check (
    parsed_items is null or jsonb_typeof(parsed_items) = 'array'
  );

alter table public.import_logs
  add column if not exists raw_text text,
  add column if not exists parsed_output jsonb;
