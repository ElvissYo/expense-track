# Expense Tracker

AI-assisted personal expense tracker built with Next.js, TypeScript, Tailwind CSS,
Supabase PostgreSQL, Zod, date-fns, and Recharts.

Implemented features:

- Supabase email/password login with a protected dashboard
- Complete Supabase schema, category seed data, RLS policies, and private receipt bucket
- Manual expense create, read, update, and delete through `/api/expenses`
- Responsive dashboard with monthly stats and a category chart
- Telegram `/expense` command through a secret-protected `/api/telegram` webhook
- Telegram user and chat allowlist validation
- Telegram AI assistant with structured actions and deterministic fallback parsing
- Dashboard review queue for AI and legacy NLP imports
- Telegram receipt photo OCR with private Supabase Storage attachments
- Gmail receipt auto-import with duplicate detection and import logs

## Scaffold Commands

```powershell
npx create-next-app@latest expense-tracker-app --typescript --tailwind --eslint --app --src-dir --use-npm --import-alias "@/*" --yes
cd expense-tracker-app
npm install @supabase/ssr @supabase/supabase-js zod date-fns recharts lucide-react
```

## Phase 1 Setup

1. Create a free Supabase project.
2. Open Supabase SQL Editor and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Open Supabase Authentication, add the dashboard user, and set an email/password.
4. Copy `.env.example` to `.env.local` and replace its placeholders with project values.
5. Keep `SUPABASE_STORAGE_BUCKET=receipts` unless you also update the bucket name in the schema.
6. Start the app.

```powershell
npm run dev
```

Open `http://localhost:3000`. Unauthenticated visits are redirected to `/login`.

## Environment Variables

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
GMAIL_IMPORT_SECRET=
APP_BASE_URL=http://localhost:3000
SUPABASE_STORAGE_BUCKET=receipts
OCR_SPACE_API_KEY=
AI_PROVIDER=openai-compatible
AI_API_KEY=
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
CRON_SECRET=
DEFAULT_SUMMARY_CHANNEL=telegram
SUMMARY_TIMEZONE=Asia/Jakarta
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
```

Only the Supabase URL and anon key are browser-visible. The service role key is only
available through the server-only admin client.

## Phase A AI Assistant Upgrade

For an existing Supabase project, run this migration in the Supabase SQL Editor:

```text
supabase/migrations/20260602230000_phase_a_ai_assistant.sql
supabase/migrations/20260608090000_telegram_ai_parser.sql
```

For a fresh project, running `supabase/schema.sql` is enough. No additional npm
dependency is required for Phase A.

Phase A adds the channel-neutral AI core, structured Zod action schema, Indonesian
date resolver, expense search, pending confirmation system, AI audit logs, and
monthly budget service.

Phase B routes Telegram text messages through the channel-neutral assistant core.
For Telegram free-text expense capture, `/api/telegram` first calls the dedicated
LLM parser in `src/lib/ai/parseExpenseWithAI.ts`, validates the JSON with Zod,
saves `needs_review` expenses with source `telegram_ai`, and writes `raw_text`
plus `parsed_output` to `import_logs`. If the AI provider is unavailable or
returns invalid JSON, deterministic rule-based parsing is used only as fallback.

`AI_PROVIDER` supports `openai`, `openai-compatible`, `openrouter`, `gemini`,
and `local`. Keep `AI_BASE_URL` for OpenAI-compatible, OpenRouter, or local
providers when their endpoint differs from the default.

## Main Structure

```text
supabase/
  schema.sql
src/
  app/
    api/expenses/route.ts
    api/gmail-import/route.ts
    api/telegram/route.ts
    dashboard/
    login/
  components/dashboard/
  lib/
    supabase/
    validations/
  types/
  proxy.ts
```

## Checks

```powershell
npm run lint
npm run build
npm run test
npm audit --omit=dev --audit-level=moderate
```

## Telegram Command Setup

1. Create a Telegram bot with BotFather and place its token in `.env.local`.
2. Send `/start` to the bot before configuring its webhook.
3. Read your Telegram user ID directly from the Bot API:

```powershell
$env:TELEGRAM_BOT_TOKEN = "replace-me"
(Invoke-RestMethod "https://api.telegram.org/bot$env:TELEGRAM_BOT_TOKEN/getUpdates").result.message.from
```

4. Add the allowed Telegram ID in Supabase SQL Editor:

```sql
insert into public.telegram_users (user_id, telegram_user_id, is_allowed)
select id, 123456789, true
from public.profiles
where email = 'dashboard-user@example.com';
```

5. After deploying to Vercel, configure the webhook:

```powershell
$env:TELEGRAM_BOT_TOKEN = "replace-me"
$env:TELEGRAM_WEBHOOK_SECRET = "replace-with-a-long-random-secret"
$env:APP_BASE_URL = "https://your-vercel-project.vercel.app"

Invoke-RestMethod `
  -Method Post `
  -Uri "https://api.telegram.org/bot$env:TELEGRAM_BOT_TOKEN/setWebhook" `
  -Body @{
    url = "$env:APP_BASE_URL/api/telegram"
    secret_token = $env:TELEGRAM_WEBHOOK_SECRET
  }
```

Supported command:

```text
/expense 25000 food nasi padang
```

Supported natural-language example:

```text
ayam 20k sama cabe 5k
kemarin gojek 18 ribu
kemarin nasi padang harusnya 28000 bukan 25000
hapus transaksi kopi kemarin
transaksi tanggal 12 Mei apa aja?
berapa total makan bulan ini?
buat budget makan bulan ini 1,5 juta
budget makan sisa berapa?
```

Natural-language expense imports default to `needs_review`. Existing expense
updates and deletes require a Telegram confirmation reply such as `iya`, `confirm`,
or `batal`. AI decisions and executions are stored in `ai_action_logs`.

The first accepted message binds the allowed Telegram user to its chat ID.

## Telegram Receipt OCR Setup

1. Request a free API key from [OCR.space](https://ocr.space/ocrapi/freekey).
2. Set `OCR_SPACE_API_KEY` in `.env.local` and in Vercel project environment variables.
3. Keep `SUPABASE_STORAGE_BUCKET=receipts`. The SQL schema creates this private bucket.
4. Send a receipt photo to the Telegram bot.

The pipeline chooses the largest Telegram photo variant within the OCR.space free-tier
1 MB file limit, stores it under the authenticated user's private storage path, sends
the image to OCR.space over HTTPS, and creates a `needs_review` expense. If OCR or
receipt parsing fails, the dashboard receives an `ocr_failed` or `parser_failed`
item that can be ignored.

Receipt images and OCR text are sensitive data. Images are not exposed through public
Supabase URLs. OCR.space is still an external processor because the image binary is
sent to its API for recognition.

## Gmail Apps Script Setup

1. Open [Google Apps Script](https://script.google.com/) and create a standalone project.
2. Copy [`apps-script/gmail-receipt-scanner.gs`](./apps-script/gmail-receipt-scanner.gs)
   into its editor.
3. Open Project Settings and add these Script Properties:

```text
APP_BASE_URL=https://your-vercel-project.vercel.app
GMAIL_IMPORT_SECRET=use-the-same-long-secret-as-vercel
DASHBOARD_USER_EMAIL=dashboard-user@example.com
```

4. Run `installHourlyTrigger()` once and approve the requested permissions.
5. Run `scanGmailReceipts()` once to test the importer.

The scanner searches receipt-like Gmail threads from the last 30 days, sends plaintext
email content truncated to 50 KB to `/api/gmail-import`, and labels successfully handled
threads with `expense-tracker-imported`. The endpoint validates `x-import-secret`,
auto-confirms successfully parsed Gmail payments, keeps parser failures visible for
review, skips exact retries, and conservatively skips potential duplicates only when
merchant, amount, and transaction date match.

Gmail text is sensitive. It is stored only in the expense `raw_text` field for review.
Import logs store metadata without duplicating the email body.

## Deploy To Vercel

1. Push the repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add every variable from `.env.example` to the Vercel project environment variables.
4. Deploy the project.
5. Set `APP_BASE_URL` to the final HTTPS Vercel URL in Vercel and redeploy.
6. Configure the Telegram webhook using the PowerShell command above.
7. Configure the Apps Script properties using the same deployed URL and Gmail import secret.

The Supabase service-role key, Telegram token, webhook secret, Gmail import secret, and
OCR.space key must remain server-only. Never prefix them with `NEXT_PUBLIC_`.

## Testing Checklist

- Run `supabase/schema.sql` and confirm the ten seeded categories exist.
- Create a Supabase Auth user and verify `/dashboard` redirects to `/login` when signed out.
- Sign in and test manual add, edit, and delete.
- Send `/expense 25000 food nasi padang` and confirm a `confirmed` Telegram command expense.
- Send `ayam 20k sama cabe 5k` and confirm two `needs_review` items.
- Confirm and ignore AI review items from the dashboard.
- Send a receipt photo under 1 MB and confirm a private Storage object plus a review item.
- Run `scanGmailReceipts()` and verify Gmail import logs appear on the dashboard.
- Send the same Gmail payload twice and confirm the second request is skipped.
- Run `npm run test`, `npm run lint`, `npm run build`, and the production dependency audit.
