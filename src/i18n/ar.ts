/**
 * Unified Arabic UI and error messages for the client application (8.3.3).
 */
export const AR_MESSAGES = {
  auth: {
    loginRequired: 'يرجى تسجيل الدخول أولاً لإتمام الطلب',
    loginRequiredShort: 'يرجى تسجيل الدخول أولاً',
    sessionExpired: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول',
    unauthorizedAdmin: 'غير مصرح لك بالوصول إلى لوحة الإدارة',
  },
  orders: {
    networkError:
      'تعذر الاتصال بالخادم لإرسال الطلب، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى',
    createFailed: 'حدث خطأ أثناء إنشاء الطلب، يرجى المحاولة مرة أخرى',
    directDeliveredForbidden:
      'لا يمكن تعيين حالة الطلب إلى تم التسليم مباشرة؛ يجب التحقق من كود الاستلام عبر الخادم',
    pinFormatError: 'يرجى إدخال كود مكون من 4 أرقام',
    pinRequiredError: 'يرجى إدخال كود تأكيد الاستلام المكون من 4 أرقام',
    pinInvalidError: 'كود تأكيد الاستلام غير صحيح',
    pinNetworkError: 'تعذر الاتصال بالخادم للتحقق من الكود حالياً',
    statusNotes: {
      new: 'تم تسجيل الطلب وبانتظار مراجعة الإدارة',
      under_review: 'طلبك قيد المراجعة والتدقيق من الإدارة',
      accepted: 'تمت الموافقة على الطلب وتوجيهه للمتجر للتجهيز',
      preparing: 'بدأ المتجر في تحضير وتجهيز طلبك الآن',
      out_for_delivery: 'طلبك خرج للتوصيل وهو في طريقه إلى عنوانك في فاقوس',
      delivered: 'تم توصيل وتسليم الطلب بنجاح',
      rejected: 'تعذر اعتماد الطلب من قبل الإدارة',
      cancelled: 'تم إلغاء هذا الطلب',
    },
  },
  coupons: {
    invalidOrExpired: 'كوبون الخصم غير صالح أو منتهي الصلاحية',
    expired: 'انتهت صلاحية هذا الكوبون',
    minOrderRequired: (minOrder: number) =>
      `الحد الأدنى لتطبيق هذا الكوبون هو ${minOrder} ج.م`,
    appliedSuccess: (percent: number) => `تم تطبيق خصم ${percent}% بنجاح`,
  },
  network: {
    timeout: 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى',
    genericError: 'حدث خطأ غير متوقع في الاتصال بالخادم',
  },
  reviews: {
    loadFailed: 'تعذر تحميل التقييمات الآن، يرجى تحديث الصفحة للمحاولة مرة أخرى',
  },
} as const;
