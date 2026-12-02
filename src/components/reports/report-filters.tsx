"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Download, FileText, X } from "lucide-react";
import { Field, Input, Select } from "@/components/form";
import { buttonClass, Card } from "@/components/ui";
import { PERIOD_TYPES, REPORT_HELP, REPORT_LABEL, REPORT_TYPES, type ReportParams } from "@/lib/reports/range";

/** URL-synced report controls plus download links that carry the same params. */
export function ReportFilters({
  params, today, people, canPickEmployee,
}: {
  params: ReportParams; today: string; people: { id: number; name: string }[]; canPickEmployee: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const period = PERIOD_TYPES.includes(params.type);

  function apply(patch: Partial<Record<"type" | "date" | "from" | "to" | "employee", string>>) {
    const next = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      type: params.type, date: params.date, from: params.from, to: params.to,
      employee: params.employee ? String(params.employee) : undefined, ...patch,
    };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  const exportQs = new URLSearchParams();
  exportQs.set("type", params.type);
  if (params.date) exportQs.set("date", params.date);
  if (params.from) exportQs.set("from", params.from);
  if (params.to) exportQs.set("to", params.to);
  if (params.employee && canPickEmployee) exportQs.set("employee", String(params.employee));
  const href = (format: string) => `/api/reports/export?format=${format}&${exportQs.toString()}`;
  const filtered = !!(params.date || params.from || params.to || params.employee);

  return (
    <Card className="mb-4 space-y-4 p-4" aria-busy={pending}>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report type">
        {REPORT_TYPES.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={params.type === t}
            onClick={() => apply({ type: t, date: "", from: "", to: "" })}
            className={`h-8 rounded-full border px-3 text-xs font-medium transition ${
              params.type === t ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-muted hover:bg-surface-2 hover:text-text"}`}>
            {REPORT_LABEL[t].replace(" report", "")}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{REPORT_HELP[params.type]}</p>

      <div className="flex flex-wrap items-end gap-3">
        {period ? (
          <Field label={params.type === "daily" ? "Day" : params.type === "weekly" ? "Week containing" : "Month containing"} htmlFor="rp-date">
            <Input id="rp-date" type="date" className="w-44" value={params.date ?? today}
              onChange={(e) => apply({ date: e.target.value })} />
          </Field>
        ) : (
          <>
            <Field label="From" htmlFor="rp-from">
              <Input id="rp-from" type="date" className="w-44" value={params.from ?? ""} onChange={(e) => apply({ from: e.target.value })} />
            </Field>
            <Field label="To" htmlFor="rp-to">
              <Input id="rp-to" type="date" className="w-44" value={params.to ?? ""} onChange={(e) => apply({ to: e.target.value })} />
            </Field>
          </>
        )}
        {canPickEmployee ? (
          <Field label="Employee" htmlFor="rp-emp">
            <Select id="rp-emp" className="w-52" value={params.employee ?? ""} onChange={(e) => apply({ employee: e.target.value })}>
              <option value="">All employees</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        ) : null}
        {filtered ? (
          <button type="button" onClick={() => apply({ date: "", from: "", to: "", employee: "" })} className={buttonClass("ghost", "md")}>
            <X className="size-4" /> Clear
          </button>
        ) : null}
        <div className="ml-auto flex gap-2">
          <a href={href("xlsx")} className={buttonClass("secondary", "md")}><Download className="size-4" /> Excel</a>
          <a href={href("pdf")} className={buttonClass("secondary", "md")}><FileText className="size-4" /> PDF</a>
        </div>
      </div>
    </Card>
  );
}
