import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";

// ملف ICS للمواعيد القادمة يُستورد في تقويم Apple أو Google أو Outlook.
// العناوين مختصرة دون أسماء أطراف، لأن التقويمات الخارجية خارج حماية النظام.
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const LABEL: Record<string, string> = {
  hearing: "جلسة قضية", settlement_session: "جلسة تراضٍ", objection_deadline: "آخر موعد اعتراض على مخالفة",
  judgment_objection: "آخر موعد اعتراض على حكم", contract_end: "انتهاء عقد", investigation: "جلسة تحقيق", task: "مهمة",
};

export async function GET() {
  const { sb } = await requireSession();
  const { data } = await sb.from("calendar_events").select("id, kind, starts_at, all_day, record_ref")
    .gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 180 * 86_400_000).toISOString()).order("starts_at");
  const now = stamp(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//legal-ops//ar", "CALSCALE:GREGORIAN"];
  for (const e of data ?? []) {
    const s = new Date(e.starts_at);
    lines.push("BEGIN:VEVENT", `UID:${e.id}@legal-ops`, `DTSTAMP:${now}`);
    if (e.all_day) {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(s).replace(/-/g, "");
      lines.push(`DTSTART;VALUE=DATE:${day}`);
    } else {
      lines.push(`DTSTART:${stamp(s)}`, `DTEND:${stamp(new Date(s.getTime() + 3_600_000))}`);
    }
    lines.push(`SUMMARY:${esc(`${LABEL[e.kind] ?? e.kind} ${e.record_ref ?? ""}`.trim())}`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:تذكير", "END:VALARM",
      ...(e.all_day ? [] : ["BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:تذكير", "END:VALARM"]), "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  await sb.rpc("log_access", { p_action: "export", p_table: "calendar_events", p_details: { events: data?.length ?? 0 } });
  return new NextResponse(lines.join("\r\n"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="legal-calendar.ics"', "Cache-Control": "no-store" },
  });
}
