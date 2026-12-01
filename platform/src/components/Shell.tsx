"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { CaptureDialog } from "./CaptureDialog";
import { CommandBar } from "./CommandBar";
import { supabaseBrowser } from "@/lib/supabase/client";
import { GROUP_LABEL, type NavGroup, type NavItem } from "@/lib/modules";

type Props = {
  nav: NavItem[];
  user: { name: string; email: string };
  idleMinutes: number;
  initialCollapsed: boolean;
  inboxCount: number;
  alerts: { title: string; body: string | null; link: string | null }[];
  children: React.ReactNode;
};

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax; secure`;
}

export function Shell({ nav, user, idleMinutes, initialCollapsed, inboxCount, alerts, children }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [warn, setWarn] = useState(false);
  const [capture, setCapture] = useState(false);
  const [dropped, setDropped] = useState<File | null>(null);
  const [command, setCommand] = useState(false);
  const [dragging, setDragging] = useState(false);
  const last = useRef(0);

  const signOut = useCallback(async () => {
    const sb = supabaseBrowser();
    await sb.rpc("log_access", { p_action: "logout" }).then(() => undefined, () => undefined);
    await sb.auth.signOut();
    router.replace("/login");
  }, [router]);

  // الخروج التلقائي عند عدم النشاط، مع تنبيه قبله بدقيقة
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

  // اختصارات لوحة المفاتيح: ⌘K أو / للأوامر والبحث، N للإضافة
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCommand(true); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") { e.preventDefault(); setCommand(true); }
      if (e.key.toLowerCase() === "n" || e.key === "ى") { e.preventDefault(); setCapture(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // سحب ملف إلى أي مكان في البرنامج يفتح نافذة الإضافة به
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setDragging(true); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false); };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault(); setDragging(false);
      setDropped(e.dataTransfer.files[0]); setCapture(true);
    };
    window.addEventListener("dragover", over); window.addEventListener("dragleave", leave); window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
  }, []);

  function toggleCollapse() { setCookie("sidebar", collapsed ? "open" : "collapsed"); setCollapsed(!collapsed); }
  function toggleTheme() {
    const r = document.documentElement;
    const cur = r.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    r.dataset.theme = next; setCookie("theme", next);
  }

  const groups = (["day", "files", "money", "team", "admin"] as NavGroup[])
    .map((g) => ({ g, items: nav.filter((n) => n.group === g) })).filter((x) => x.items.length);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="min-h-full md:grid transition-[grid-template-columns] duration-200" style={{ gridTemplateColumns: collapsed ? "68px 1fr" : "236px 1fr" }}>
      <aside className="bg-surface border-line md:border-e md:sticky md:top-0 md:h-dvh flex md:flex-col gap-0.5 p-2 md:p-3 overflow-x-auto md:overflow-y-auto border-b md:border-b-0">
        <Link href="/" className="hidden md:block px-1.5 pb-3 pt-1" aria-label="تمكين · الشؤون القانونية">
          {collapsed ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/mark.png" alt="تمكين" className="brand-light h-8 w-auto mx-auto" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/mark-white.png" alt="تمكين" className="brand-dark h-8 w-auto mx-auto" />
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo.png" alt="شركة تمكين الدولية للأجهزة المنزلية" className="brand-light h-12 w-auto" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo-white.png" alt="شركة تمكين الدولية للأجهزة المنزلية" className="brand-dark h-12 w-auto" />
              <span className="block text-[11.5px] text-muted mt-1">إدارة الشؤون القانونية</span>
            </>
          )}
        </Link>
        {groups.map(({ g, items }) => (
          <div key={g} className="contents md:block">
            {!collapsed && GROUP_LABEL[g] && <div className="hidden md:block text-[11px] text-muted px-2.5 pt-3 pb-1">{GROUP_LABEL[g]}</div>}
            {items.map((n) => (
              <Link key={n.key} href={n.href} title={n.label} aria-current={isActive(n.href) ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] text-[13.5px] whitespace-nowrap shrink-0 transition-colors
                  ${isActive(n.href) ? "bg-accent-soft text-accent font-semibold" : "text-muted hover:text-fg hover:bg-surface-2"}`}>
                <Icon name={n.icon} />
                <span className={collapsed ? "md:hidden" : ""}>{n.label}</span>
                {n.key === "inbox" && inboxCount > 0 && <span className={`ms-auto text-[11px] rounded-full bg-accent text-accent-fg px-1.5 num ${collapsed ? "md:hidden" : ""}`}>{inboxCount}</span>}
              </Link>
            ))}
          </div>
        ))}
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 bg-surface/90 backdrop-blur border-b border-line flex items-center gap-2 px-4 py-2.5" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
          <button onClick={toggleCollapse} className="hidden md:grid size-9 place-items-center rounded-[10px] border border-line" aria-label="طي القائمة الجانبية"><Icon name="menu" /></button>
          <button onClick={() => setCommand(true)} className="flex-1 max-w-[520px] flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2 text-[13px] text-muted text-start">
            <Icon name="search" size={16} /><span className="flex-1 truncate">اسأل أو ابحث: «جلسات هذا الأسبوع»، رقم قضية، اسم…</span>
            <kbd className="hidden sm:inline text-[11px] border border-line rounded px-1.5" dir="ltr">⌘K</kbd>
          </button>
          <div className="flex-1" />
          <button onClick={() => { setDropped(null); setCapture(true); }} className="btn btn-primary py-2" title="إضافة (N)"><Icon name="plus" size={16} /><span className="hidden sm:inline">إضافة</span></button>
          <button onClick={toggleTheme} className="size-9 grid place-items-center rounded-[10px] border border-line" aria-label="الوضع الليلي والنهاري"><Icon name="sun" /></button>
          <button onClick={signOut} className="size-9 grid place-items-center rounded-[10px] border border-line" aria-label="تسجيل الخروج" title={`${user.name} · تسجيل الخروج`}><Icon name="logout" /></button>
        </header>
        {alerts.map((a, i) => (
          <div key={i} role="alert" className="bg-bad-soft text-bad px-4 py-2 text-sm flex gap-2 items-center">
            <b>{a.title}:</b><span className="flex-1">{a.body}</span>{a.link && <Link href={a.link} className="underline">عرض</Link>}
          </div>
        ))}
        <main className="watermark flex-1 p-4 md:p-6 min-w-0" style={{ paddingInline: "max(16px, env(safe-area-inset-left))" }}>{children}</main>
      </div>

      <CaptureDialog open={capture} initialFile={dropped} onClose={() => { setCapture(false); setDropped(null); }} />
      <CommandBar open={command} onClose={() => setCommand(false)} />

      {dragging && (
        <div className="fixed inset-0 z-40 bg-accent/15 border-4 border-dashed border-accent grid place-items-center pointer-events-none">
          <div className="card px-6 py-4 text-lg font-semibold">أفلت الملف ليقرأه النظام ويقترح أين يحفظه</div>
        </div>
      )}
      {warn && (
        <div role="alertdialog" className="fixed bottom-4 inset-x-4 md:inset-x-auto md:end-6 z-50 card shadow-card p-4 flex items-center gap-3">
          <span className="text-sm">سيتم تسجيل خروجك خلال دقيقة لعدم النشاط.</span>
          <button className="btn btn-primary" onClick={() => { last.current = Date.now(); setWarn(false); }}>متابعة العمل</button>
        </div>
      )}
    </div>
  );
}
