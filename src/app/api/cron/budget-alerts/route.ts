import { NextResponse } from "next/server";
import { runBudgetAlerts } from "@/lib/budget/budget-alert-runner";
import { secretsMatch } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

function getRequestSecret(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length);
  }

  return new URL(request.url).searchParams.get("secret");
}

async function handleBudgetAlerts(request: Request) {
  if (!secretsMatch(getRequestSecret(request), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runBudgetAlerts({
      admin: createAdminClient(),
    });

    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    console.error("Budget alert cron failed", error);
    return NextResponse.json(
      { error: "Budget alert cron failed." },
      { status: 500 },
    );
  }
}

export const GET = handleBudgetAlerts;
export const POST = handleBudgetAlerts;
