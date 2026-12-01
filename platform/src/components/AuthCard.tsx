export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="watermark min-h-full grid place-items-center px-4 py-10" style={{ paddingInline: "max(16px, env(safe-area-inset-left))" }}>
      <div className="w-full max-w-[400px]">
        <div className="grid justify-items-center gap-1 mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.png" alt="شركة تمكين الدولية للأجهزة المنزلية" className="brand-light h-16 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-white.png" alt="شركة تمكين الدولية للأجهزة المنزلية" className="brand-dark h-16 w-auto" />
          <div className="text-sm text-muted">إدارة الشؤون القانونية</div>
        </div>
        <div className="card p-6 shadow-card">
          <h1 className="text-xl font-semibold mb-1">{title}</h1>
          {intro && <p className="text-sm text-muted mb-5">{intro}</p>}
          {children}
        </div>
      </div>
    </main>
  );
}
