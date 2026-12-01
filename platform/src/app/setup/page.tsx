import { AuthCard } from "@/components/AuthCard";
import { isConfigured } from "@/lib/env";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (isConfigured()) redirect("/");
  return (
    <AuthCard title="النظام غير مهيأ بعد" intro="متغيرات الاتصال بقاعدة البيانات غير موجودة في بيئة التشغيل.">
      <ol className="text-sm text-muted list-decimal ps-5 grid gap-1">
        <li>أنشئ مشروع Supabase مستقلًا للبيئة.</li>
        <li>طبّق ملفات <code dir="ltr">supabase/migrations</code> بالترتيب.</li>
        <li>انسخ <code dir="ltr">.env.example</code> إلى <code dir="ltr">.env.local</code> واملأ القيم.</li>
        <li>راجع <code dir="ltr">docs/ar/operations.md</code>.</li>
      </ol>
    </AuthCard>
  );
}
