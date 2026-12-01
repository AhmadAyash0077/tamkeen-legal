# دليل التشغيل والتهيئة

هذا الدليل لتهيئة بيئة جديدة (تجريبية أو إنتاج) من الصفر. لا تستخدم بيانات حقيقية في البيئة التجريبية.

## المتطلبات

- Node.js 22 أو أحدث.
- مشروع Supabase مستقل لكل بيئة. لا تستخدم مشروع البرنامج الحالي.
- للتطوير المحلي: PostgreSQL 16 لتشغيل اختبارات قاعدة البيانات، أو Supabase CLI مع Docker.

## 1. إنشاء مشروع Supabase

1. أنشئ مشروعًا جديدًا. للتجربة تكفي الخطة المجانية. للإنتاج راجع قسم التكاليف في وثيقة المعمارية.
2. من **SQL Editor** طبّق ملفات `supabase/migrations` بالترتيب الأبجدي، ملفًا بعد ملف.
3. للبيئة التجريبية فقط: طبّق `supabase/seed/dev_seed.sql` (فروع وقوائم اصطناعية).

## 2. إعدادات لوحة Supabase (إلزامية)

| المكان | الإعداد | القيمة |
|---|---|---|
| Project Settings → API → Exposed schemas | أضف `app` | `public, graphql_public, app` |
| Authentication → Sign In / Providers → Email | Allow new users to sign up | **متوقف** |
| Authentication → Sign In / Providers | Anonymous sign-ins | **متوقف** |
| Authentication → Multi-Factor | TOTP | **مفعّل** |
| Authentication → Policies → Password | الحد الأدنى للطول | 12، مع أحرف وأرقام |
| Authentication → URL Configuration | Site URL | رابط النظام، مثل `https://legal.example.com` |
| Authentication → URL Configuration | Redirect URLs | `https://legal.example.com/auth/callback` |
| Authentication → Email Templates → Invite user | رابط الدعوة | `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=invite` |

إيقاف التسجيل العام وحده لا يكفي ولا نعتمد عليه وحده: قاعدة البيانات نفسها ترفض إنشاء أي حساب دون دعوة مفتوحة.

## 3. متغيرات البيئة

انسخ `.env.example` إلى `.env.local` (أو إلى إعدادات الاستضافة) واملأ:

| المتغير | المصدر | سري؟ |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API | لا |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API (المفتاح العام) | لا |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API (مفتاح الخدمة) | **نعم، في الخادم فقط** |
| `PII_ENCRYPTION_KEY` | يُولَّد محليًا: 32 بايت base64 | **نعم** |
| `PII_HMAC_KEY` | يُولَّد محليًا: 32 بايت base64 | **نعم** |
| `APP_ORIGIN` | رابط النظام | لا |
| `NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES` | مدة الخمول قبل الخروج التلقائي | لا |

توليد مفتاح:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

احفظ نسخة من `PII_ENCRYPTION_KEY` في مكان آمن خارج الخادم. فقدانه يعني تعذر قراءة أرقام الهوية المشفرة.

## 4. أول مدير نظام

1. من SQL Editor أنشئ دعوة (غيّر البريد والاسم):

   ```sql
   insert into app.invitations (email, full_name, role_key, max_confidentiality)
   values ('admin@your-company.example', 'مدير النظام', 'system_admin', 1);
   ```

2. من Authentication → Users → **Invite user** أرسل الدعوة للبريد نفسه.
3. يفتح المدير الرابط، ويعيّن كلمة مرور، ويسجّل المصادقة الثنائية.
4. يدعو المدير بقية الموظفين من شاشة **المستخدمون والصلاحيات**.

مدير النظام يدير الحسابات والإعدادات فقط، ولا يرى السجلات القانونية. لرؤيتها يُدعى المستخدم بدور «مدير الشؤون القانونية».

## 5. التشغيل محليًا

```bash
cd platform
npm ci
cp .env.example .env.local   # ثم املأ القيم
npm run dev                  # http://localhost:3000
```

## 6. الاختبارات

```bash
# PostgreSQL 16 محلي على المنفذ 54329 (أو حدد TEST_DATABASE_ADMIN_URL)
npm test            # اختبارات الوحدات + اختبارات أمان قاعدة البيانات
npm run typecheck
npm run lint
npm run build
# اختبار المتصفح بعد npm run build و npx next start -p 3100:
BASE_URL=http://localhost:3100 node tests/e2e/smoke.mjs
```

اختبارات قاعدة البيانات تنشئ قاعدة مؤقتة باسم `legal_test` وتحذفها في كل تشغيل، ولا تتصل بأي مشروع سحابي.

## 7. شاشة العرض التنفيذية

1. من **شاشة العرض** أنشئ رابطًا وانسخه فورًا (يظهر مرة واحدة).
2. افتح الرابط على متصفح الشاشة الكبيرة، وانقر مرتين لملء الشاشة.
3. تتحدث الأرقام كل 15 ثانية دون إعادة تحميل.
4. عند فقدان الجهاز أو انتهاء الحاجة: **إلغاء** من الشاشة نفسها، فيتوقف الرابط فورًا.

الرمز في جزء `#` من الرابط، فلا يُرسل إلى خادم الويب ولا يظهر في سجلاته.
