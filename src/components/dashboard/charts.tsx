"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { STATUS_LABEL, type TaskStatus } from "@/lib/domain";
import type { TrendPoint } from "@/lib/analytics/buckets";
import { Card, CardHeader } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface MemberRow { id: number; name: string; completed: number; open: number; overdue: number }

const STATUS_COLOR: Record<TaskStatus, string> = {
  NOT_STARTED: "#94a3b8", IN_PROGRESS: "#3b82f6", ON_HOLD: "#f59e0b",
  PENDING_REVIEW: "#8b5cf6", COMPLETED: "#10b981", CANCELLED: "#ef4444",
};
const tip = { backgroundColor: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)" };
const tick = { fontSize: 11, fill: "var(--muted)" };

function Empty({ text }: { text: string }) {
  return <p className="py-16 text-center text-sm text-muted">{text}</p>;
}

export function StatusChart({ data }: { data: { status: TaskStatus; count: number }[] }) {
  const rows = data.filter((d) => d.count > 0).map((d) => ({ ...d, name: STATUS_LABEL[d.status] }));
  return (
    <Card className="p-5">
      <CardHeader title="Status distribution" />
      {rows.length === 0 ? <Empty text="No tasks yet" /> : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="count" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                {rows.map((r) => <Cell key={r.status} fill={STATUS_COLOR[r.status]} />)}
              </Pie>
              <Tooltip contentStyle={tip} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function TrendChart({ week, month }: { week: TrendPoint[]; month: TrendPoint[] }) {
  const [mode, setMode] = useState<"week" | "month">("week");
  const data = mode === "week" ? week : month;
  return (
    <Card className="p-5">
      <CardHeader
        title="Completion trend"
        description={mode === "week" ? "Tasks completed per week" : "Tasks completed per month"}
        action={
          <div role="group" aria-label="Trend granularity" className="flex rounded-lg border border-border p-0.5 text-xs">
            {(["week", "month"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                className={cn("rounded-md px-2.5 py-1", mode === m ? "bg-accent text-accent-fg" : "text-muted hover:text-text")}>
                {m === "week" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>
        }
      />
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={tick} />
            <YAxis allowDecimals={false} tick={tick} />
            <Tooltip contentStyle={tip} />
            <Line type="monotone" dataKey="count" name="Completed" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function MemberChart({ data }: { data: MemberRow[] }) {
  return (
    <Card className="p-5">
      <CardHeader title="Member performance" description="Completed, open and overdue tasks per assignee" />
      {data.length === 0 ? <Empty text="No assigned tasks yet" /> : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={tick} interval={0} />
              <YAxis allowDecimals={false} tick={tick} />
              <Tooltip contentStyle={tip} />
              <Legend />
              <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[3, 3, 0, 0]} />
              <Bar dataKey="open" name="Open" fill="#3b82f6" radius={[3, 3, 0, 0]} />
              <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
