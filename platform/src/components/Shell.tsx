"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { supabaseBrowser } from "@/lib/supabase/client";
import { GROUP_LABEL, type NavItem } from "@/lib/modules";

type Props = {
  nav: (NavItem & { label: string })[];
  user: { name: string; email: string };
  idleMinutes: number;
  initialCollapsed: boolean;
  children: React.ReactNode;
};

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax; secure`;
}

export function Shell({ nav, user, idleMinutes, initialCollapsed, children }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [warn, setWarn] = useState(false);
  const last = useRef(0);

  const signOut = useCallback(async () => {
    const sb = supabaseBrowser();
    await sb.rpc("log_access", { p_action: "logout" }).then(() => undefined, () => undefined);
    await sb.auth.signOut();
    router.replace("/login");
  }, [router]);

  // تسجيل الخروج التلقائي عند عدم النشاط، مع تنبيه قبله بدقيقة
  useEffect(() => {
    last.current = Date.now();
    const bump = () => { last.current = Date.now(); setWarn(false); };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const id = window.setInterval(() => {
      const idle = (Date.now() - last.current) / 60_000;
      if (idle >= idleMinutes) signOut();
      else if (idle >= idleMinutes - 1) setWarn(true);
    }, 10_000);
    return () => { events.forEach((e) => window.removeEventListener(e, bump)); window.clearInterval(id); };
  }, [idleMinutes, signOut]);

  function toggleCollapse() {
    setCookie("sidebar", collapsed ? "open" : "collapsed");
    setCollapsed(!collapsed);
  }
  function toggleTheme() {
    const r = document.documentElement;
    const cur = r.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    r.dataset.theme = next;
    setCookie("theme", next);
  }
  function toggleLocale() {
    setCookie("locale", document.documentElement.lang === "ar" ? "en" : "ar");
    router.refresh();
  }

  const groups = (["main", "records", "contracts", "work", "admin"] as const)
    .map((g) => ({ g, items: nav.filter((n) => n.group === g) }))
    .filter((x) => x.items.length);

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="min-h-full md:grid transition-[grid-template-columns] duration-200"
      style={{ gridTemplateColumns: collapsed ? "68px 1fr" : "248px 1fr" }}>
      <aside className="bg-surface border-line md:border-e md:sticky md:top-0 md:h-dvh flex md:flex-col gap-1 p-2 md:p-3 overflow-x-auto md:overflow-y-auto border-b md:border-b-0">
        <div className="hidden md:flex items-center gap-2.5 px-1.5 pb-4 pt-1">
          <div className="size-9 shrink-0 rounded-[10px] bg-accent text-accent-fg grid place-items-center font-display font-semibold">ت</div>
          {!collapsed && <span className="font-display font-semibold text-[14.5px] whitespace-nowrap">الشؤون القانونية</span>}
        </div>
        {groups.map(({ g, items }) => (
          <div key={g} className="contents md:block">
            {!collapsed && GROUP_LABEL.ar[g] && <div className="hidden md:block text-[11px] text-muted px-2.5 pt-3 pb-1">{GROUP_LABEL.ar[g]}</div>}
            {items.map((n) => (
              <Link key={n.key} href={n.href} title={n.label} aria-current={isActive(n.href) ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] whitespace-nowrap shrink-0 transition-colors
                  ${isActive(n.href) ? "bg-accent-soft text-accent font-semibold" : "text-muted hover:text-fg hover:bg-surface-2"}`}>
                <Icon name={n.icon} />
                <span className={collapsed ? "md:hidden" : ""}>{n.label}</span>
              </Link>
            ))}
          </div>
        ))}
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 bg-surface/90 backdrop-blur border-b border-line flex items-center gap-2 px-4 py-2.5"
          style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
          <button onClick={toggleCollapse} className="hidden md:grid size-9 place-items-center rounded-[10px] border border-line" aria-label="طي القائمة الجانبية">
            <Icon name="menu" />
          </button>
          <div className="flex-1" />
          <button onClick={toggleLocale} className="size-9 grid place-items-center rounded-[10px] border border-line" aria-label="تغيير اللغة" title="English / العربية">
            <Icon name="globe" />
          </button>
          <button onClick={toggleTheme} className="size-9 grid place-items-center rounded-[10px] border border-line" aria-label="الوضع الليلي والنهاري">
            <Icon name="sun" />
          </button>
          <div className="hidden sm:block text-end leading-tight px-2">
            <div className="text-[13px] font-semibold">{user.name}</div>
            <div className="text-[11px] text-muted" dir="ltr">{user.email}</div>
          </div>
          <button onClick={signOut} className="size-9 grid place-items-center rounded-[10px] border border-line" aria-label="تسجيل الخروج">
            <Icon name="logout" />
          </button>
        </header>
        <main className="p-4 md:p-6 min-w-0" style={{ paddingInline: "max(16px, env(safe-area-inset-left))" }}>{children}</main>
      </div>

      {warn && (
        <div role="alertdialog" className="fixed bottom-4 inset-x-4 md:inset-x-auto md:end-6 z-50 card shadow-card p-4 flex items-center gap-3">
          <span className="text-sm">سيتم تسجيل خروجك خلال دقيقة لعدم النشاط.</span>
          <button className="btn btn-primary" onClick={() => { last.current = Date.now(); setWarn(false); }}>متابعة العمل</button>
        </div>
      )}
    </div>
  );
}
