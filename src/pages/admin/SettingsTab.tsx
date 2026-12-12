import React, { useState, useEffect } from 'react';
import {
  Wallet,
  ShieldAlert,
  Download,
  History,
  Trash2,
  Database,
  Truck,
  CheckCircle2,
  AlertTriangle,
  X,
  Phone,
  MessageCircle,
  RotateCcw,
} from 'lucide-react';
import { PlatformSettings } from '../../types';
import { COMPLAINTS_CONTACT } from '../../../shared';
import {
  DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE,
  WHATSAPP_TEMPLATE_VARIABLES,
  renderWhatsAppConfirmationMessage,
} from '../../utils/whatsappMessage';
import {
  DatabaseStats,
  savePlatformSettings,
  exportDatabaseBackup,
  seedInitialDatabase,
  purgeAllDatabaseData,
} from '../../services/adminService';
import {
  AdminActivityEntry,
  clearAdminActivityLog,
  recordAdminActivity,
} from './adminConstants';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface SettingsTabProps {
  initialSettings: PlatformSettings;
  dbStats: DatabaseStats | null;
  onRefreshData: () => void;
  activityLog: AdminActivityEntry[];
  onRefreshActivityLog: () => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const PROJECT_CONFIRM_PHRASE = 'أوردرك فاقوس';

export const SettingsTab: React.FC<SettingsTabProps> = ({
  initialSettings,
  dbStats,
  onRefreshData,
  activityLog,
  onRefreshActivityLog,
  actorName,
  onNotify,
}) => {
  // Wallet Settings Form
  const [vodafoneCash, setVodafoneCash] = useState(
    initialSettings.vodafoneCashNumber || ''
  );
  const [instaPay, setInstaPay] = useState(
    initialSettings.instaPayAccount || ''
  );
  const [orangeCash, setOrangeCash] = useState(
    initialSettings.orangeCashNumber || ''
  );
  const [etisalatCash, setEtisalatCash] = useState(
    initialSettings.etisalatCashNumber || ''
  );
  const [wePay, setWePay] = useState(initialSettings.wePayNumber || '');
  const [recipientName, setRecipientName] = useState(
    initialSettings.walletRecipientName || ''
  );
  const [instructions, setInstructions] = useState(
    initialSettings.walletInstructions || ''
  );
  const [whatsappTemplate, setWhatsappTemplate] = useState(
    initialSettings.whatsappConfirmationTemplate || DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE
  );
  const [isSavingWhatsappTemplate, setIsSavingWhatsappTemplate] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Sync when initialSettings loads from Firestore
  useEffect(() => {
    setVodafoneCash(initialSettings.vodafoneCashNumber || '');
    setInstaPay(initialSettings.instaPayAccount || '');
    setOrangeCash(initialSettings.orangeCashNumber || '');
    setEtisalatCash(initialSettings.etisalatCashNumber || '');
    setWePay(initialSettings.wePayNumber || '');
    setRecipientName(initialSettings.walletRecipientName || '');
    setInstructions(initialSettings.walletInstructions || '');
    setWhatsappTemplate(
      initialSettings.whatsappConfirmationTemplate || DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE
    );
  }, [initialSettings]);

  // Danger Zone unlock state
  const isDevEnv = Boolean(import.meta.env.DEV);
  const [confirmPhraseInput, setConfirmPhraseInput] = useState('');
  const isDangerUnlocked =
    isDevEnv || confirmPhraseInput.trim() === PROJECT_CONFIRM_PHRASE;

  // Danger Zone Confirmation Modal with 2-second countdown
  const [dangerAction, setDangerAction] = useState<'seed' | 'purge' | null>(
    null
  );
  const [countdown, setCountdown] = useState(2);
  const [isRunningDanger, setIsRunningDanger] = useState(false);

  const dangerModalRef = useDialogAccessibility(
    Boolean(dangerAction),
    () => setDangerAction(null)
  );

  useEffect(() => {
    if (!dangerAction) {
      setCountdown(2);
      return;
    }
    setCountdown(2);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [dangerAction]);

  const handleSaveWallets = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      await savePlatformSettings({
        ...initialSettings,
        vodafoneCashNumber: vodafoneCash.trim(),
        instaPayAccount: instaPay.trim(),
        orangeCashNumber: orangeCash.trim(),
        etisalatCashNumber: etisalatCash.trim(),
        wePayNumber: wePay.trim(),
        walletRecipientName: recipientName.trim(),
        walletInstructions: instructions.trim(),
      });
      recordAdminActivity(
        'تحديث أرقام المحافظ الإلكترونية وحساب إنستا باي',
        recipientName.trim() || 'إعدادات الدفع',
        actorName
      );
      onRefreshActivityLog();
      onRefreshData();
      onNotify('تم حفظ إعدادات المحافظ الإلكترونية', 'success');
    } catch {
      onNotify('تعذر حفظ إعدادات المحافظ.', 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSaveWhatsappTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = whatsappTemplate.trim();
    if (!trimmed) {
      onNotify('لا يمكن حفظ قالب رسالة فارغ.', 'error');
      return;
    }
    setIsSavingWhatsappTemplate(true);
    try {
      await savePlatformSettings({
        ...initialSettings,
        whatsappConfirmationTemplate: trimmed,
      });
      recordAdminActivity(
        'تحديث قالب رسالة تأكيد الطلب عبر واتساب',
        'إعدادات الواتساب',
        actorName
      );
      onRefreshActivityLog();
      onRefreshData();
      onNotify('تم حفظ قالب رسالة تأكيد الطلب عبر واتساب بنجاح', 'success');
    } catch {
      onNotify('تعذر حفظ قالب رسالة الواتساب.', 'error');
    } finally {
      setIsSavingWhatsappTemplate(false);
    }
  };

  const previewWhatsappMessage = renderWhatsAppConfirmationMessage(
    {
      id: 'sample-order',
      orderNumber: 'ORDK-2026-4821',
      customerId: 'sample',
      customerName: 'أحمد محمود',
      customerPhone: '01012345678',
      deliveryAddress: 'فاقوس - شارع الدروس بجوار المسجد الكبير',
      storeId: 'sample-store',
      storeName: 'مطعم المثال',
      items: [
        {
          productId: 'p1',
          productName: 'وجبة مشويات مكس',
          quantity: 2,
          unitPrice: 180,
          totalPrice: 360,
        },
        {
          productId: 'p2',
          productName: 'بطاطس عائلي',
          quantity: 1,
          unitPrice: 45,
          totalPrice: 45,
        },
      ],
      subtotal: 405,
      deliveryFee: 20,
      deliveryFeeSetByAdmin: true,
      discount: 0,
      total: 425,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      status: 'new',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    whatsappTemplate
  );

  const handleDownloadBackup = async () => {
    try {
      const json = await exportDatabaseBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orderak-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      recordAdminActivity('تنزيل نسخة احتياطية JSON لقاعدة البيانات', 'Firestore', actorName);
      onRefreshActivityLog();
      onNotify('تم تنزيل النسخة الاحتياطية بنجاح', 'success');
    } catch {
      onNotify('تعذر تصدير النسخة الاحتياطية.', 'error');
    }
  };

  const handleConfirmDangerAction = async () => {
    if (!dangerAction || countdown > 0) return;
    setIsRunningDanger(true);
    try {
      if (dangerAction === 'seed') {
        const res = await seedInitialDatabase();
        recordAdminActivity(
          'تهيئة وحفظ البيانات الأساسية في Firestore',
          `${res.storesCount} متجر و ${res.productsCount} صنف`,
          actorName
        );
        onNotify(
          `تم تهيئة وحفظ ${res.storesCount} متجر و ${res.productsCount} صنف في Firestore`,
          'success'
        );
      } else {
        const res = await purgeAllDatabaseData();
        recordAdminActivity(
          'تنظيف ومسح قاعدة البيانات بالكامل',
          `حذف ${res.deletedStores} متجر و ${res.deletedProducts} صنف و ${res.deletedOrders} طلب`,
          actorName
        );
        onNotify(
          `تم تنظيف قاعدة البيانات (${res.deletedStores} متجر، ${res.deletedProducts} صنف)`,
          'success'
        );
      }
      onRefreshActivityLog();
      onRefreshData();
      setDangerAction(null);
    } catch {
      onNotify('حدث خطأ أثناء تنفيذ إجراء قاعدة البيانات.', 'error');
    } finally {
      setIsRunningDanger(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Electronic Wallets Settings */}
      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand">
          <div>
            <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
              <Wallet className="w-5 h-5 text-brand" />
              إعدادات المحافظ الإلكترونية وإنستا باي
            </h2>
            <p className="text-[13px] text-ink-muted">
              تظهر هذه الأرقام للعملاء عند اختيار الدفع الإلكتروني قبل إتمام الطلب
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveWallets} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                رقم فودافون كاش (Vodafone Cash)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={vodafoneCash}
                onChange={(e) => setVodafoneCash(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                عنوان إنستا باي (InstaPay IPA)
              </label>
              <input
                type="text"
                dir="ltr"
                value={instaPay}
                onChange={(e) => setInstaPay(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                رقم أورانج كاش (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={orangeCash}
                onChange={(e) => setOrangeCash(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                رقم اتصالات كاش (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={etisalatCash}
                onChange={(e) => setEtisalatCash(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                رقم WE Pay (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={wePay}
                onChange={(e) => setWePay(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                اسم المستلم الظاهر للعميل
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-bold text-ink-secondary mb-1">
              تعليمات التحويل للعميل
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full bg-paper border border-sand rounded-[8px] p-3 text-[15px] text-ink"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingSettings}
              className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSavingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات المحافظ'}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-3">
        <div className="pb-3 border-b border-sand">
          <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
            <Truck className="w-5 h-5 text-brand" />
            تسعير التوصيل لكل طلب
          </h2>
          <p className="text-[13px] text-ink-muted mt-1">
            لا يظهر سعر التوصيل للعميل قبل تأكيد الطلب. عند وصول طلب جديد في تبويب «الطلبات»، تحدّد الإدارة سعر التوصيل المناسب، ليظهر فوراً للعميل مع الإجمالي النهائي.
          </p>
        </div>
        <div className="p-3.5 rounded-[10px] bg-brand-light border border-brand/30 text-[13px] text-brand font-semibold">
          سياسة التسعير الحالية: التوصيل يُحدد بواسطة الإدارة بعد تأكيد الطلب لكل عميل ومنطقة من شاشة «الطلبات».
        </div>
      </section>

      {/* WhatsApp Order Confirmation Template Editor */}
      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-sand">
          <div>
            <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-brand" />
              قالب رسالة تأكيد الطلب عبر واتساب
            </h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              تُستخدم هذه الرسالة الجاهزة عند الضغط على «تأكيد الطلب عبر واتساب» أو «نسخ الرسالة» في بطاقة الطلب
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWhatsappTemplate(DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE)}
            className="min-h-[38px] px-3 rounded-[8px] bg-paper border border-sand text-[12px] font-bold text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة النص الافتراضي</span>
          </button>
        </div>

        <form onSubmit={handleSaveWhatsappTemplate} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-bold text-ink-muted me-1">
              المتغيرات المتاحة (اضغط لإدراجها):
            </span>
            {WHATSAPP_TEMPLATE_VARIABLES.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setWhatsappTemplate((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : ' '}${v.key}`)}
                className="px-2.5 py-1 rounded-[8px] bg-brand-light hover:bg-brand text-brand hover:text-white border border-brand/25 text-[12px] font-bold transition-colors cursor-pointer"
              >
                <span className="font-mono" dir="ltr">{v.key}</span> ({v.label})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1.5">
                نص القالب القابل للتعديل
              </label>
              <textarea
                rows={11}
                value={whatsappTemplate}
                onChange={(e) => setWhatsappTemplate(e.target.value)}
                className="w-full bg-paper focus:bg-white border border-sand rounded-[10px] p-3 text-[14px] text-ink leading-relaxed focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <div className="text-[13px] font-bold text-ink-secondary mb-1.5">
                معاينة حية للرسالة ببيانات طلب افتراضي:
              </div>
              <pre className="w-full min-h-[260px] bg-[#E8F5EF]/60 border border-[#0B6B4C]/25 rounded-[10px] p-3.5 text-[13px] text-ink whitespace-pre-wrap font-sans leading-relaxed">
                {previewWhatsappMessage}
              </pre>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingWhatsappTemplate}
              className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSavingWhatsappTemplate ? 'جاري الحفظ...' : 'حفظ قالب رسالة الواتساب'}
              </span>
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-3">
        <div className="pb-3 border-b border-sand">
          <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
            <Phone className="w-5 h-5 text-brand" />
            رقم الشكاوى وخدمة العملاء
          </h2>
          <p className="text-[13px] text-ink-muted mt-1">
            بيانات مسؤول الشكاوى الظاهرة للعملاء في مركز المساعدة، التذييل، وصفحة تتبع الطلب
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[10px] bg-paper border border-sand">
          <div>
            <div className="text-[15px] font-bold text-ink">
              {initialSettings.complaintsContactName || COMPLAINTS_CONTACT.fullName}
            </div>
            <div className="text-[13px] text-ink-muted">{COMPLAINTS_CONTACT.role}</div>
          </div>
          <a
            href={COMPLAINTS_CONTACT.telHref}
            dir="ltr"
            className="font-mono text-[15px] font-bold text-brand hover:underline"
          >
            {initialSettings.complaintsPhone || COMPLAINTS_CONTACT.phone}
          </a>
        </div>
      </section>

      {/* 2. Operator Activity Log */}
      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand">
          <div>
            <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
              <History className="w-5 h-5 text-brand" />
              سجل نشاط المشغّل ({activityLog.length})
            </h2>
            <p className="text-[13px] text-ink-muted">
              يوثّق آخر التعديلات والقرارات التشغيلية (من غيّر ماذا ومتى)
            </p>
          </div>

          {activityLog.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearAdminActivityLog();
                onRefreshActivityLog();
                onNotify('تم مسح سجل النشاط المحلي', 'success');
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-paper border border-sand text-[13px] font-bold text-ink-secondary hover:text-ink"
            >
              مسح السجل
            </button>
          )}
        </div>

        {activityLog.length === 0 ? (
          <p className="text-[13px] text-ink-muted py-4 text-center">
            لا توجد عمليات مسجلة بعد في هذه الجلسة.
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-sand">
            {activityLog.map((entry) => (
              <div
                key={entry.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink">{entry.action}</span>
                  <span className="text-ink-secondary">— {entry.target}</span>
                </div>
                <div className="flex items-center gap-2 text-ink-muted">
                  <span>بواسطة: {entry.actor}</span>
                  <span>•</span>
                  <span>
                    {new Date(entry.timestamp).toLocaleTimeString('ar-EG', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Backup & Danger Zone */}
      <section className="bg-white rounded-[14px] border-2 border-hibiscus/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-sand">
          <div>
            <h2 className="text-[17px] font-bold text-hibiscus flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" />
              منطقة الخطر وصيانة قاعدة البيانات
            </h2>
            <p className="text-[13px] text-ink-secondary mt-0.5">
              إجراءات حساسة تؤثر على جميع المتاجر والأصناف والطلبات المسجلة في Firestore
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper border border-sand hover:bg-sand/50 text-ink text-[13px] font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-brand" />
            تنزيل نسخة احتياطية (JSON)
          </button>
        </div>

        {/* Unlock Gate if not in DEV */}
        {!isDevEnv && (
          <div className="p-3.5 rounded-[8px] bg-paper border border-sand space-y-2">
            <label className="block text-[13px] font-bold text-ink">
              لتفعيل أزرار منطقة الخطر، اكتب اسم المشروع «{PROJECT_CONFIRM_PHRASE}» للتأكيد:
            </label>
            <input
              type="text"
              value={confirmPhraseInput}
              onChange={(e) => setConfirmPhraseInput(e.target.value)}
              placeholder={PROJECT_CONFIRM_PHRASE}
              className="w-full max-w-xs min-h-[44px] bg-white border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-[14px] bg-paper border border-sand flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-bold text-ink">
                تهيئة وحفظ البيانات في Firestore
              </h3>
              <p className="text-[13px] text-ink-muted mt-1">
                يعيد رفع المتاجر والأصناف والعروض الافتراضية إلى قاعدة البيانات.
              </p>
            </div>
            <button
              type="button"
              disabled={!isDangerUnlocked}
              onClick={() => setDangerAction('seed')}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-warning text-white text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Database className="w-4 h-4" />
              تهيئة وحفظ البيانات في Firestore
            </button>
          </div>

          <div className="p-4 rounded-[14px] bg-hibiscus-soft/40 border border-hibiscus/30 flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-bold text-hibiscus">
                تنظيف قاعدة البيانات بالكامل
              </h3>
              <p className="text-[13px] text-ink-secondary mt-1">
                يحذف جميع المتاجر ({dbStats?.storesCount ?? 0}) والأصناف (
                {dbStats?.productsCount ?? 0}) والطلبات ({dbStats?.ordersCount ?? 0}) نهائياً.
              </p>
            </div>
            <button
              type="button"
              disabled={!isDangerUnlocked}
              onClick={() => setDangerAction('purge')}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-hibiscus hover:bg-hibiscus-deep text-white text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              تنظيف قاعدة البيانات
            </button>
          </div>
        </div>
      </section>

      {/* Danger Zone 2-Second Countdown Confirmation Modal */}
      {dangerAction && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={dangerModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="danger-modal-title"
            className="bg-white rounded-[14px] border border-sand shadow-modal w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-sand">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-[8px] bg-hibiscus-soft text-hibiscus flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 id="danger-modal-title" className="text-[17px] font-bold text-ink">
                  {dangerAction === 'seed'
                    ? 'تأكيد تهيئة وحفظ البيانات في Firestore'
                    : 'تحذير: تنظيف ومسح قاعدة البيانات بالكامل'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDangerAction(null)}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-[8px] bg-paper border border-sand space-y-2 text-[13px] text-ink-secondary">
              <p className="font-bold text-ink">العناصر المتأثرة حالياً في قاعدة البيانات:</p>
              <ul className="list-disc pr-5 space-y-1">
                <li>المتاجر المسجلة: {dbStats?.storesCount ?? 0} متجر</li>
                <li>الأصناف المسجلة: {dbStats?.productsCount ?? 0} صنف</li>
                <li>العروض والكوبونات: {dbStats?.offersCount ?? 0} عرض</li>
                <li>الطلبات المسجلة: {dbStats?.ordersCount ?? 0} طلب</li>
              </ul>
              <p className="pt-1 font-bold text-hibiscus">
                {dangerAction === 'seed'
                  ? 'سيتم الكتابة فوق المتاجر والأصناف الافتراضية بنفس المعرّفات.'
                  : 'هذا الإجراء سيحذف جميع الوثائق المذكورة أعلاه نهائياً ولا يمكن التراجع عنه.'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isRunningDanger}
                onClick={() => setDangerAction(null)}
                className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={countdown > 0 || isRunningDanger}
                onClick={handleConfirmDangerAction}
                className={`min-h-[44px] px-5 py-2 rounded-[8px] text-white text-[15px] font-bold transition-colors disabled:opacity-50 ${
                  dangerAction === 'purge'
                    ? 'bg-hibiscus hover:bg-hibiscus-deep'
                    : 'bg-warning hover:opacity-95'
                }`}
              >
                {isRunningDanger
                  ? 'جاري التنفيذ...'
                  : countdown > 0
                  ? `انتظر ${countdown} ثانية للتأكيد...`
                  : dangerAction === 'seed'
                  ? 'تأكيد تهيئة البيانات الآن'
                  : 'تأكيد مسح قاعدة البيانات نهائياً'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
