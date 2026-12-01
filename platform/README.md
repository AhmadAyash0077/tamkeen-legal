# منظومة الشؤون القانونية — Legal Operations System

النظام الجديد لإدارة الشؤون القانونية في شركة تمكين، مصمم ليديره شخص واحد بمساعدة فريق إلكتروني. يُبنى بجانب البرنامج الحالي (في جذر المستودع) دون أن يمسّه، ثم تُنقل البيانات إليه بعد اكتماله ومطابقته.

- **الواجهة**: Next.js 16، TypeScript، Tailwind CSS، عربية RTL مع الإنجليزية.
- **البيانات**: PostgreSQL على Supabase، مع RLS على كل جدول وسجل تدقيق متسلسل.
- **الدخول**: دعوة فقط، ومصادقة ثنائية إلزامية.

## الوثائق

| الوثيقة | المحتوى |
|---|---|
| [docs/ar/operations.md](docs/ar/operations.md) | التهيئة والتشغيل والاختبارات |
| [docs/ar/database.md](docs/ar/database.md) | الجداول والعلاقات والقيود |
| [docs/ar/users-permissions.md](docs/ar/users-permissions.md) | الأدوار والصلاحيات وإدارة المستخدمين |
| [docs/ar/release-a-report.md](docs/ar/release-a-report.md) | تقرير الإصدار أ والاختبارات والحدود |
| [docs/ar/release-b-report.md](docs/ar/release-b-report.md) | تقرير الإصدار ب: الإدارة بشخص واحد |

## الأوامر

```bash
npm ci
npm run dev        # تطوير
npm test           # اختبارات الوحدات وأمان قاعدة البيانات (PostgreSQL محلي)
npm run typecheck
npm run lint
npm run build
```

لا تُستخدم بيانات حقيقية في التطوير أو الاختبار. لا تُرفع ملفات `.env*` (عدا `.env.example`).
