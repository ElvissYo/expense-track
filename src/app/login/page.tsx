import { WalletCards } from "lucide-react";
import { login } from "@/app/login/actions";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12 text-slate-950">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl shadow-black/30 sm:p-9">
        <div className="mb-8 flex items-center gap-3">
          <div className="rounded-2xl bg-orange-100 p-3 text-orange-600">
            <WalletCards size={26} />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-orange-600">
              Expense Tracker
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              Sign in to dashboard
            </h1>
          </div>
        </div>

        <p className="mb-6 text-sm leading-6 text-slate-500">
          Track and review your personal expenses in one place.
        </p>

        {error ? (
          <p className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <form action={login} className="space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            Email
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              name="email"
              placeholder="name@email.com"
              required
              type="email"
            />
          </label>

          <label className="block text-sm font-semibold text-slate-700">
            Password
            <input
              autoComplete="current-password"
              className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              name="password"
              required
              type="password"
            />
          </label>

          <button
            className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-orange-700 focus:outline-none focus:ring-4 focus:ring-orange-200"
            type="submit"
          >
            Sign in
          </button>
        </form>
      </section>
    </main>
  );
}
