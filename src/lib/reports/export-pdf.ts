import "server-only";
import PDFDocument from "pdfkit";
import type { Report } from "./build";

/** Landscape A4 table with a repeating header row and page numbers. */
export function reportToPdf(report: Report): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36, bufferPages: true, info: { Title: report.title, Author: "Task Tracker" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const usable = doc.page.width - left - doc.page.margins.right;
    const totalW = report.columns.reduce((s, c) => s + c.width, 0);
    const widths = report.columns.map((c) => (c.width / totalW) * usable);
    const bottom = () => doc.page.height - doc.page.margins.bottom - 14;

    doc.font("Helvetica-Bold").fontSize(18).fillColor("#111827").text(report.title);
    doc.font("Helvetica").fontSize(9).fillColor("#4b5563")
      .text(`Period: ${report.range.label}   |   Scope: ${report.scopeLabel}   |   Generated: ${report.generatedOn}`)
      .text(report.summary.map((s) => `${s.label}: ${s.value}`).join("   |   "));
    doc.moveDown(0.8);

    const drawHeader = () => {
      const y = doc.y;
      doc.rect(left, y, usable, 20).fill("#2f4eae");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
      let x = left;
      report.columns.forEach((c, i) => {
        doc.text(c.header, x + 4, y + 6, { width: widths[i] - 8, align: c.align ?? "left", lineBreak: false });
        x += widths[i];
      });
      doc.y = y + 22;
    };

    drawHeader();
    doc.font("Helvetica").fontSize(8.5);
    if (report.rows.length === 0) {
      doc.fillColor("#4b5563").text("No tasks match this report.", left + 4, doc.y + 4);
    }
    report.rows.forEach((row, ri) => {
      const heights = row.map((cell, i) => doc.heightOfString(String(cell), { width: widths[i] - 8 }));
      const h = Math.max(...heights) + 8;
      if (doc.y + h > bottom()) {
        doc.addPage();
        drawHeader();
        doc.font("Helvetica").fontSize(8.5);
      }
      const y = doc.y;
      if (ri % 2 === 1) doc.rect(left, y, usable, h).fill("#f3f4f6");
      doc.fillColor("#111827");
      let x = left;
      row.forEach((cell, i) => {
        doc.text(String(cell), x + 4, y + 4, { width: widths[i] - 8, align: report.columns[i].align ?? "left" });
        x += widths[i];
      });
      doc.y = y + h;
    });

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font("Helvetica").fontSize(8).fillColor("#6b7280")
        .text(`Page ${i + 1} of ${range.count}`, left, doc.page.height - doc.page.margins.bottom + 6, { width: usable, align: "right", lineBreak: false });
    }
    doc.end();
  });
}
