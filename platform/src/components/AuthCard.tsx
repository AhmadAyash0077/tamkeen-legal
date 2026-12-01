export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-full grid place-items-center px-4 py-10" style={{ paddingInline: "max(16px, env(safe-area-inset-left))" }}>
      <div className="w-full max-w-[400px]">
        <div className="flex items-center gap-3 mb-6">
          <div className="size-10 rounded-xl bg-accent text-accent-fg grid place-items-center font-display font-semibold text-lg">ت</div>
          <div>
            <div className="font-display font-semibold leading-tight">منظومة الشؤون القانونية</div>
            <div className="text-xs text-muted">Legal Operations System</div>
          </div>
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
