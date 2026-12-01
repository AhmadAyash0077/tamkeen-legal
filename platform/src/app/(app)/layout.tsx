import { cookies } from "next/headers";
import { Shell } from "@/components/Shell";
import { NAV } from "@/lib/modules";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const LABELS: Record<string, string> = {
  dashboard: "لوحة التحكم", cases: "القضايا", executions: "طلبات التنفيذ", settlements: "التراضي والصلح",
  investigations: "التحقيقات", violations: "المخالفات", contracts: "العقود", wholesale: "عملاء الجملة",
  attestations: "التصديقات", instruments: "السندات والضمانات", claims: "المطالبات المالية", parties: "الأطراف",
  documents: "المستندات", tasks: "المهام", users: "المستخدمون والصلاحيات", display: "شاشة العرض", audit: "سجل التدقيق",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile, can } = await requireSession();
  const nav = NAV.filter((n) => can(n.key, "view")).map((n) => ({ ...n, label: LABELS[n.key] ?? n.key }));
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  return (
    <Shell nav={nav} user={{ name: profile.full_name, email: profile.email }} initialCollapsed={collapsed}
      idleMinutes={Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES ?? 15)}>
      {children}
    </Shell>
  );
}
