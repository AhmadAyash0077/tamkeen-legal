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

## 4. الحساب الرئيسي (مسؤول الشؤون القانونية)

القسم يديره شخص واحد، فحسابه يملك كل الأقسام والإعدادات.

1. من SQL Editor أنشئ دعوة (غيّر البريد والاسم):

   ```sql
   insert into app.invitations (email, full_name, role_key, max_confidentiality)
   values ('legal@your-company.example', 'مسؤول الشؤون القانونية', 'operator', 3);
   ```

2. من Authentication → Users → **Invite user** أرسل الدعوة للبريد نفسه.
3. افتح الرابط، وعيّن كلمة مرور، وسجّل المصادقة الثنائية بتطبيق مصادقة.
4. **سجّل جهاز مصادقة ثانيًا** (جوال احتياطي أو تطبيق على جهاز آخر) حتى لا يتوقف العمل عند فقدان الجوال.
5. من **الحسابات والطوارئ** ادعُ حساب **الطوارئ** لشخص تعتمده الشركة (انظر دليل الصلاحيات).

## 4.1 مكتبة الأنظمة (للمستشار القانوني)

```bash
DATABASE_URL=postgresql://... node scripts/load-laws.mjs ../laws/all.json
```

تُحمّل 4586 مادة من 66 نظامًا، كل مادة برابط صفحتها في موقع هيئة الخبراء. أعد التشغيل عند تحديث ملف المكتبة.

## 4.2 الجدولة

في Supabase: Database → Extensions → فعّل **pg_cron**، ثم أعد تطبيق `20261202000400_laws_health_reports.sql`. تُنشأ أربع مهام: تشغيل الفريق الإلكتروني كل 15 دقيقة، وملخص بداية اليوم (6:00) ونهايته (17:00)، ولقطات التقارير اليومية والأسبوعية والشهرية والسنوية. حالتها تظهر في **سلامة النظام**.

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

## 7. الشاشة التنفيذية

1. من **الشاشة التنفيذية** أنشئ جهاز عرض واختر «تنقل تلقائي» أو «عرض ثابت».
2. افتح الرابط **مرة واحدة** على متصفح الشاشة (يفضل ضبطه صفحة بداية أو وضع Kiosk). يُحفظ التفويض على الجهاز ويُحذف من شريط العنوان.
3. بعدها تعمل الشاشة تلقائيًا كل يوم بفتح `/tv` فقط، وتتحدث كل 15 ثانية، وتُظهر تنبيهًا إذا انقطع الاتصال.
4. لإلغاء تفويض الجهاز عن بعد: **إلغاء** من الصفحة نفسها، فيتوقف خلال 15 ثانية ويُمسح التفويض من الجهاز.

تعرض أرقامًا إجمالية فقط: لا أسماء أطراف ولا أرقام هويات ولا تفاصيل تحقيقات.

## 8. النسخ الاحتياطي والاستعادة

المستودع **عام** على GitHub، فلا تُحفظ فيه أي نسخة أو بيانات، ولا تُشغَّل النسخ من GitHub Actions (سجلاتها عامة).

```bash
# كلمة مرور طويلة تُحفظ خارج الخادم (ومعها نسخة ورقية في مكان آمن)
openssl rand -base64 48 > ~/.legal-backup-pass && chmod 600 ~/.legal-backup-pass

# نسخة مشفرة (AES-256) لقاعدة البيانات والحسابات، والمرفقات اختياريًا
DATABASE_URL=postgresql://...  BACKUP_DIR=/Volumes/Backup/legal  BACKUP_PASSPHRASE_FILE=~/.legal-backup-pass \
SUPABASE_URL=https://...  SUPABASE_SERVICE_ROLE_KEY=...  scripts/backup.sh

# اختبار استعادة فعلي شهريًا على أي خادم PostgreSQL (يُنشئ قاعدة مؤقتة ويحذفها)
BACKUP_FILE=/Volumes/Backup/legal/legal-backup-XXXX.tar.enc  BACKUP_PASSPHRASE_FILE=~/.legal-backup-pass \
RESTORE_ADMIN_URL=postgresql://.../postgres  SOURCE_DATABASE_URL=postgresql://...  scripts/restore-test.sh
```

- كل نسخة وكل اختبار استعادة يُسجَّل في قاعدة البيانات ويظهر في **سلامة النظام**، والموظف التقني ينبه إذا مر 7 أيام دون نسخة ناجحة.
- الوجهة المقترحة: قرص خارجي مشفر أو مجلد مزامنة (OneDrive/iCloud) للشركة. الملفات مشفرة قبل خروجها.
- للجدولة على جهاز مكتبي: مهمة cron أو Task Scheduler تشغّل `backup.sh` يوميًا.
- في الإنتاج على Supabase Pro توجد نسخ يومية إضافية من المزوّد (خطة مدفوعة تحتاج موافقة).

### الاستعادة الكاملة بعد عطل

1. أنشئ مشروع Supabase جديدًا وطبّق ملفات `supabase/migrations`.
2. فك التشفير: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass file:~/.legal-backup-pass -in FILE | tar -xf -`
3. `pg_restore --data-only --disable-triggers -d $DATABASE_URL auth.dump` ثم `pg_restore --data-only --disable-triggers -d $DATABASE_URL app.dump`
4. ارفع مجلد `storage/` إلى حاوية `documents` بالمسارات نفسها.
5. شغّل `scripts/restore-test.sh` على النسخة نفسها للتأكد.
