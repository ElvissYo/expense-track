"use client";

import { format } from "date-fns";
import { enUS } from "date-fns/locale";
import { ChevronDown, Inbox } from "lucide-react";
import { useState } from "react";
import type { ImportLog } from "@/types/import-log";

type ImportActivityProps = {
  logs: ImportLog[];
};

const statusLabels: Record<ImportLog["status"], string> = {
  received: "Received",
  imported: "Imported",
  skipped_duplicate: "Duplicate skipped",
  needs_review: "Needs review",
  failed: "Failed",
};

function statusClassName(status: ImportLog["status"]) {
  if (status === "skipped_duplicate") {
    return "bg-slate-100 text-slate-600";
  }

  if (status === "failed") {
    return "bg-red-50 text-red-700";
  }

  return "bg-amber-50 text-amber-700";
}

export function ImportActivity({ logs }: ImportActivityProps) {
  const [open, setOpen] = useState(false);

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <button
        aria-expanded={open}
        className="flex w-full items-center gap-3 text-left"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <div className="rounded-xl bg-slate-100 p-2 text-slate-600">
          <Inbox size={18} />
        </div>
        <div className="flex-1">
          <h2 className="text-lg font-bold tracking-tight">Import activity</h2>
          <p className="mt-1 text-xs text-slate-500">
            Ten most recent Gmail imports.
          </p>
        </div>
        <ChevronDown
          className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          size={20}
        />
      </button>

      {!open ? null : logs.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No import activity yet.
        </p>
      ) : (
        <div className="mt-5 divide-y divide-slate-100">
          {logs.map((log) => (
            <article
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              key={log.id}
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {log.message ?? "Import receipt"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {log.source} ·{" "}
                  {format(new Date(log.created_at), "d MMM yyyy, HH:mm", {
                    locale: enUS,
                  })}
                </p>
              </div>
              <span
                className={`w-fit rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${statusClassName(log.status)}`}
              >
                {statusLabels[log.status]}
              </span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
