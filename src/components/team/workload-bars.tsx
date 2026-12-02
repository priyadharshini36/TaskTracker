import { ProgressBar } from "../ui";
import type { Workload } from "@/lib/team/workload";

/** Compact workload counts + progress bar, reused on cards and the member page. */
export function WorkloadSummary({ w }: { w: Workload }) {
  const items: [string, number, string?][] = [
    ["Open", w.open], ["In progress", w.inProgress], ["Pending", w.pending],
    ["Completed", w.completed], ["Overdue", w.overdue, w.overdue > 0 ? "text-danger" : undefined],
  ];
  return (
    <div>
      <dl className="grid grid-cols-5 gap-2 text-center">
        {items.map(([label, n, cls]) => (
          <div key={label}>
            <dd className={`text-lg font-semibold tabular-nums ${cls ?? ""}`}>{n}</dd>
            <dt className="text-[11px] text-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <ProgressBar value={w.progress} className="mt-3" />
    </div>
  );
}
