import { readFile } from "node:fs/promises";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { FIN_LABEL, loadReport } from "@/lib/report";
import { requireSession } from "@/lib/session";

// تقرير Excel بالأرقام نفسها التي تظهر في الشاشة، مع مصدر كل رقم وتاريخ الإصدار
export async function GET(req: NextRequest) {
  const { sb, can } = await requireSession();
  if (!can("reports", "export")) return new NextResponse("not allowed", { status: 403 });
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const from = req.nextUrl.searchParams.get("from") ?? "";
  const to = req.nextUrl.searchParams.get("to") ?? "";
  if (!iso.test(from) || !iso.test(to)) return new NextResponse("bad period", { status: 400 });
  const r = await loadReport(sb, from, to);

  const wb = new ExcelJS.Workbook();
  wb.creator = "منظومة الشؤون القانونية";
  wb.created = new Date(r.generated_at);
  const ws = wb.addWorksheet("التقرير", { views: [{ rightToLeft: true }] });
  ws.columns = [{ width: 42 }, { width: 22 }, { width: 60 }];
  // شعار الشركة أعلى التقرير
  try {
    const logo = wb.addImage({ buffer: await readFile(join(process.cwd(), "public", "brand", "logo.png")) as unknown as ExcelJS.Buffer, extension: "png" });
    ws.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 220, height: 83 } });
    for (let i = 0; i < 5; i++) ws.addRow([]);
  } catch { /* التقرير يصدر دون الشعار إن تعذرت قراءته */ }
  ws.addRow(["شركة تمكين الدولية للأجهزة المنزلية · تقرير إدارة الشؤون القانونية"]).font = { bold: true, size: 14 };
  ws.addRow([`الفترة: ${from} إلى ${to}`]);
  ws.addRow([`صدر: ${new Date(r.generated_at).toLocaleString("en-GB", { timeZone: "Asia/Riyadh" })} (توقيت الرياض) من قاعدة البيانات مباشرة`]);
  ws.addRow([]);
  ws.addRow(["المؤشر", "القيمة", "المصدر"]).font = { bold: true };
  for (const m of r.metrics) {
    const row = ws.addRow([m.label, Number(m.value), m.source]);
    if (m.money) row.getCell(2).numFmt = "#,##0.00";
  }
  ws.addRow([]);
  ws.addRow(["الوضع المالي الحالي", "المبلغ (ريال)", "عدد السجلات"]).font = { bold: true };
  ws.addRow(["المتبقي للتحصيل لصالح الشركة", Number(r.finance.remaining_for)]).getCell(2).numFmt = "#,##0.00";
  ws.addRow(["المتبقي على الشركة", Number(r.finance.remaining_against)]).getCell(2).numFmt = "#,##0.00";
  for (const [k, l] of Object.entries(FIN_LABEL)) {
    const c = r.finance.categories[k];
    if (c) ws.addRow([l, Number(c.amount), c.count]).getCell(2).numFmt = "#,##0.00";
  }

  // ورقة تفصيلية لكل مبلغ ومصدره
  const ledger = await sb.from("finance_ledger").select("category, on_date, label, ref, amount").order("category").order("on_date");
  const ls = wb.addWorksheet("مصادر المبالغ", { views: [{ rightToLeft: true }] });
  ls.columns = [{ header: "الفئة", width: 30 }, { header: "التاريخ", width: 14 }, { header: "البيان", width: 44 }, { header: "المرجع", width: 22 }, { header: "المبلغ", width: 18 }];
  ls.getRow(1).font = { bold: true };
  for (const x of ledger.data ?? []) {
    ls.addRow([FIN_LABEL[x.category] ?? x.category, x.on_date, x.label, x.ref, Number(x.amount)]).getCell(5).numFmt = "#,##0.00";
  }

  await sb.rpc("log_access", { p_action: "export", p_table: "reports", p_details: { from, to } });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="legal-report-${from}-${to}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
