import "server-only";
import ExcelJS from "exceljs";
import type { Report } from "./build";

export async function reportToXlsx(report: Report): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Task Tracker";
  wb.created = new Date();
  const ws = wb.addWorksheet(report.title.slice(0, 31), { views: [{ state: "frozen", ySplit: 6 }] });
  const cols = report.columns.length;

  ws.mergeCells(1, 1, 1, cols);
  ws.getCell(1, 1).value = report.title;
  ws.getCell(1, 1).font = { bold: true, size: 16 };
  ws.getCell(2, 1).value = `Period: ${report.range.label}`;
  ws.getCell(3, 1).value = `Scope: ${report.scopeLabel}`;
  ws.getCell(4, 1).value = `Generated: ${report.generatedOn}`;
  ws.getCell(5, 1).value = report.summary.map((s) => `${s.label}: ${s.value}`).join("   |   ");
  ws.getCell(5, 1).font = { italic: true };

  const header = ws.getRow(6);
  report.columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2F4EAE" } };
    cell.alignment = { horizontal: c.align === "right" ? "right" : "left", vertical: "middle" };
    ws.getColumn(i + 1).width = c.width;
  });
  header.height = 22;

  for (const row of report.rows) {
    const r = ws.addRow(row);
    report.columns.forEach((c, i) => {
      r.getCell(i + 1).alignment = { horizontal: c.align === "right" ? "right" : "left", vertical: "top", wrapText: true };
    });
  }
  if (report.rows.length === 0) ws.addRow(["No tasks match this report."]);
  ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: cols } };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
