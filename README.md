# أوردرك فاقوس (Orderak Faqous)

منصة توصيل الطلبات والمطاعم والسوبر ماركت في مدينة فاقوس (React 19 + Vite + Firebase Firestore + دوال Vercel Serverless + PWA).

---

## المبادئ الأمنية والمعمارية

- **الدفع كاش عند الاستلام فقط (`cash_on_delivery`)**: لا يُسمح بأي طريقة دفع أخرى عند إنشاء الطلب، ويتم التحقق من الأسعار ورسوم التوصيل والكوبونات حصرياً على الخادم عبر `/api/create-order`.
- **إنشاء الطلبات عبر Admin SDK فقط**: تمنع قواعد `firestore.rules` إنشاء الطلبات من العميل مباشرة (`allow create: if false`)، بينما تسمح للعميل فقط بإلغاء طلبه طالما كان في حالة `new` أو `pending`.
- **حماية كود الاستلام (`Delivery PIN`)**: يُخزَّن الـ Hash المملّح (`HMAC-SHA256` مع `salt` عشوائي لكل طلب ومفتاح `PIN_HMAC_SECRET`) في مجموعة معزولة `orders_private/{orderId}` مغلقة بالكامل أمام العميل، وتتم المقارنة باستخدام `crypto.timingSafeEqual` مع عداد محاولات مخزن في Firestore لمنع التخمين (`Brute-force lockout`).
- **التحكم في الصلاحيات (`RBAC`) عبر Firebase Custom Claims**: تعتمد صلاحيات المشرف (`admin === true`) والكابتن (`role === 'courier'` أو `courierId`) حصرياً على Firebase Auth Custom Claims دون أي بريد إلكتروني ثابت في الكود.

---

## تعيين صلاحيات المشرف (Admin) أو الكابتن (Courier)

لإضافة صلاحية الأدمن (`admin: true`) لمستخدم مسجل في Firebase Authentication، استخدم السكربت `scripts/set-admin-claim.ts`:

```bash
# 1. تأكد من تمرير مفتاح حساب الخدمة (Service Account JSON) في متغير البيئة FIREBASE_SERVICE_ACCOUNT_KEY
export FIREBASE_SERVICE_ACCOUNT_KEY='{"type":"service_account","project_id":"..."}'

# 2. منح صلاحية المشرف (Admin) لبريد إلكتروني مسجل:
npx tsx scripts/set-admin-claim.ts admin@example.com admin

# 3. منح صلاحية كابتن توصيل (Courier) مع ربطه بمعرّف الكابتن:
npx tsx scripts/set-admin-claim.ts captain@example.com courier courier-1
```

> **ملاحظة:** بعد تشغيل السكربت، يجب على المستخدم تسجيل الخروج ثم تسجيل الدخول مجدداً (أو استدعاء `user.getIdToken(true)`) لتحديث رمز الـ ID Token بالـ Custom Claims الجديدة.

---

## متغيرات البيئة المطلوبة (`.env.example`)

انسخ ملف `.env.example` إلى `.env` واملأ القيم المطلوبة:

- `VITE_FIREBASE_*`: إعدادات تطبيق الويب من Firebase Console.
- `FIREBASE_SERVICE_ACCOUNT_KEY`: JSON حساب الخدمة الخاص بـ Firebase Admin SDK (لـ `api/*` والسكربتات فقط).
- `PIN_HMAC_SECRET`: مفتاح سري (32 حرفاً عشوائياً على الأقل) لتوقيع أكواد استلام الطلبات (`HMAC-SHA256`).
- `ALLOWED_ORIGINS`: قائمة النطاقات المسموح لها باستدعاء الـ API مفصولة بفواصل (مثال: `https://orderak-faqous.vercel.app`).

---

## الأوامر الأساسية

```bash
# فحص الأنواع (TypeScript)
npx tsc --noEmit

# تشغيل الاختبارات
npx vitest run

# تشغيل اختبارات قواعد Firestore باستخدام المحاكي (اختياري عند توفر Java)
npx firebase emulators:exec --only firestore "npx vitest run"

# بناء نسخة الإنتاج
npx vite build
```
