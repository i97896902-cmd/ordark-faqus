export const SERVER_MESSAGES = {
  UNIFIED_VALIDATION_ERROR:
    'بيانات الطلب المدخلة غير صالحة أو تحتوي على حقول غير مسموحة (الدفع المتاح كاش عند الاستلام فقط)',
  PAYLOAD_TOO_LARGE: 'حجم البيانات المرسلة يتجاوز الحد الأقصى المسموح به (16 كيلوبايت)',
  UNSUPPORTED_CONTENT_TYPE: 'يجب أن يكون نوع المحتوى application/json',
  METHOD_NOT_ALLOWED: 'طريقة الطلب غير مسموحة (Method Not Allowed)',
  CSRF_ORIGIN_BLOCKED: 'مصدر الطلب غير مصرح به (CSRF Origin Blocked)',
  APP_CHECK_INVALID: 'فشل التحقق من أمان التطبيق (App Check Token غير صالح)',
  RATE_LIMITED: 'محاولات كثيرة جداً، يرجى الانتظار دقيقة.',
  UNAUTHORIZED_ORDER: 'يرجى تسجيل الدخول لإتمام الطلب',
  UNAUTHORIZED_GENERIC: 'غير مصرح',
  FORBIDDEN_ADMIN: 'غير مصرح: يتطلب صلاحية مشرف موثق',
  FORBIDDEN_DELIVERY_PIN: 'غير مصرح لك بتأكيد تسليم هذا الطلب',
  STORE_NOT_FOUND: 'المتجر غير موجود',
  STORE_CLOSED: 'المتجر مغلق حالياً ولا يستقبل طلبات جديدة',
  ORDER_NOT_FOUND: 'الطلب غير موجود',
  PIN_INVALID: 'كود تأكيد الاستلام غير صحيح',
  PIN_LOCKED:
    'تم إيقاف محاولات إدخال الكود لهذا الطلب مؤقتاً بسبب تكرار المحاولات الخاطئة.',
  ORDER_ALREADY_DELIVERED: 'تم تسليم هذا الطلب بالفعل',
  ORDER_CANCELLED_OR_REJECTED: 'لا يمكن تسليم طلب ملغي أو مرفوض',
  ORDER_MUST_BE_OUT_FOR_DELIVERY:
    'يجب أن تكون حالة الطلب "في الطريق" (out_for_delivery) قبل تأكيد التسليم بالكود',
  MAX_OPEN_ORDERS_REACHED:
    'لديك 3 طلبات نشطة حالياً، يرجى انتظار استلام طلباتك الحالية قبل إرسال طلب جديد',
  ORDER_EXCEEDS_MAX_CASH: (maxTotal: number) =>
    `قيمة الطلب تتجاوز الحد الأقصى المسموح به للدفع نقداً (${maxTotal} ج.م)`,
  ORDER_BELOW_STORE_MIN: (minOrder: number) =>
    `الحد الأدنى للطلب من هذا المتجر هو ${minOrder} ج.م`,
  PHONE_VERIFICATION_REQUIRED:
    'يرجى توثيق حسابك (عبر رقم الهاتف أو البريد الإلكتروني الموثق) قبل إرسال أول طلب',
  PHONE_ALREADY_BOUND:
    'رقم الموبايل المدخل مرتبط بحساب مستخدم آخر ولا يمكن تكراره لاستغلال العروض',
  COUPON_FIRST50_USED: 'لقد استخدمت كوبون الطلب الأول (FIRST50) من قبل',
  WELCOME_BONUS_REQUIRES_VERIFIED:
    'يتطلب الحصول على الرصيد الترحيبي حساباً موثقاً بالبريد الإلكتروني أو رقم الهاتف',
  CASHBACK_ORDER_NOT_FOUND: 'الطلب غير موجود لمنح الكاش باك',
  CASHBACK_INVALID_STATE:
    'لا يمكن منح الكاش باك إلا للطلبات المكتملة (تم التسليم) الخاصة بنفس العميل',
  INTERNAL_ORDER_ERROR:
    'حدث خطأ داخلي في الخادم أثناء إنشاء الطلب، يرجى المحاولة لاحقاً',
  INTERNAL_PIN_ERROR: 'تعذر التحقق من الكود حالياً، يرجى المحاولة لاحقاً',
  INTERNAL_SERVER_ERROR: 'حدث خطأ داخلي في الخادم، يرجى المحاولة لاحقاً',
} as const;
