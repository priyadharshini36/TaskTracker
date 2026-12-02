import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getReport, ReportAccessError } from "@/lib/reports/data";
import { reportToPdf } from "@/lib/reports/export-pdf";
import { reportToXlsx } from "@/lib/reports/export-xlsx";
import { parseReportParams, reportFileName } from "@/lib/reports/range";
import { can } from "@/lib/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/reports/export?format=xlsx|pdf&type=...&date=&from=&to=&employee= */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "reports:own")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = req.nextUrl.searchParams;
  const format = sp.get("format");
  if (format !== "xlsx" && format !== "pdf") {
    return NextResponse.json({ error: "format must be xlsx or pdf" }, { status: 400 });
  }
  try {
    const params = parseReportParams(Object.fromEntries(sp.entries()));
    const report = await getReport(user, params);
    const name = reportFileName(report.type, report.range, format);
    const body = format === "xlsx" ? await reportToXlsx(report) : await reportToPdf(report);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Content-Length": String(body.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof ReportAccessError) return NextResponse.json({ error: err.message }, { status: 403 });
    console.error("report export failed", err);
    return NextResponse.json({ error: "Could not generate the report." }, { status: 500 });
  }
}
