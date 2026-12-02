"use client";

import { useMemo } from "react";
import { DataTable, type Column } from "@/components/data-table";
import { Card, EmptyState } from "@/components/ui";
import type { Cell, ReportColumn } from "@/lib/reports/build";

/** On-screen preview of exactly the rows the Excel/PDF exports contain. */
export function ReportTable({ columns, rows }: { columns: ReportColumn[]; rows: Cell[][] }) {
  const cols = useMemo<Column<Cell[]>[]>(
    () => columns.map((c, i) => ({
      key: c.key,
      header: c.header,
      className: c.align === "right" ? "text-right tabular-nums" : undefined,
      cell: (row) => String(row[i]),
      sortValue: (row) => {
        const v = row[i];
        if (typeof v === "number") return v;
        const n = /^-?\d+(\.\d+)?%?$/.test(v) ? parseFloat(v) : NaN;
        return Number.isNaN(n) ? v : n;
      },
    })),
    [columns],
  );
  return (
    <Card>
      <DataTable columns={cols} rows={rows} rowKey={(r) => r.join("|")} pageSize={15}
        empty={<EmptyState title="No tasks match this report" description="Try a different period or employee." />} />
    </Card>
  );
}
