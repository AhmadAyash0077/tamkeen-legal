import { cookies } from "next/headers";
import { Shell } from "@/components/Shell";
import { NAV } from "@/lib/modules";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { sb, profile, can } = await requireSession();
  const nav = NAV.filter((n) => can(n.key === "dashboard" ? "dashboard" : n.key, "view") || (n.key === "calendar" && can("calendar")));
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  const [{ count }, { data: alerts }, { data: roles }] = await Promise.all([
    sb.from("intake_items").select("id", { count: "exact", head: true }).in("status", ["open", "proposed", "needs_info"]).is("deleted_at", null),
    sb.from("notifications").select("title, body, link").is("read_at", null).eq("kind", "emergency").order("created_at", { ascending: false }).limit(3),
    sb.from("user_roles").select("role_key").eq("user_id", profile.id),
  ]);
  if ((roles ?? []).some((r) => r.role_key === "emergency")) {
    nav.push({ key: "settings", label: "صلاحية الطوارئ", href: "/emergency", group: "admin", icon: "shield" });
  }
  return (
    <Shell nav={nav} user={{ name: profile.full_name, email: profile.email }} initialCollapsed={collapsed} inboxCount={count ?? 0}
      alerts={alerts ?? []} idleMinutes={Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES ?? 15)}>
      {children}
    </Shell>
  );
}
