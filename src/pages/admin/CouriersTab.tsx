import React, { useState, useMemo } from 'react';
import {
  Bike,
  Phone,
  MessageCircle,
  Plus,
  ExternalLink,
  AlertTriangle,
  MapPin,
  Radio,
  ListFilter,
  X,
  CheckCircle2,
  Clock,
  Trash2,
  Mail,
  Crown,
  ShieldCheck,
  Lock,
  Banknote,
  KeyRound,
  UserPlus,
  FileCheck2,
  RotateCcw,
} from 'lucide-react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';
import {
  FAQOUS_ZONES,
  addCourierByEmail,
  addCourierByPhoneAndCode,
  assignCourierToOrder,
  deleteCourierById,
  clearAllCouriers,
  recordCourierCashSettlement,
  setCourierLeaderRole,
  unassignCourierFromOrder,
  updateCourierLocationAndStatus,
  updateCourierProfileAndSettings,
} from '../../services/courierService';
import { computeCourierFinancials } from '../../utils/geofence';
import { generateNumericAccessCode } from '../../utils/courierCodeHash';
import { AdminCourierRadarTab } from '../../components/AdminCourierRadarTab';
import {
  formatPhoneForWhatsApp,
  getOrderWaitingMinutes,
  isOrderActive,
  recordAdminActivity,
} from './adminConstants';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface CouriersTabProps {
  couriers: DeliveryCourier[];
  orders: Order[];
  onOpenCourierPortal: (courierId: string) => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

const COURIER_STATUS_LABELS: Record<CourierStatus, string> = {
  available: 'متاح',
  busy: 'في توصيلة',
  offline: 'مش متاح',
};

export const CouriersTab: React.FC<CouriersTabProps> = ({
  couriers,
  orders,
  onOpenCourierPortal,
  actorName,
  onNotify,
  onActivityLogged,
}) => {
  const [subView, setSubView] = useState<'list' | 'radar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | CourierStatus>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [assignModalCourier, setAssignModalCourier] = useState<DeliveryCourier | null>(null);
  const [busyOrderActionId, setBusyOrderActionId] = useState<string | null>(null);

  // Quick Add by Phone + Access Code
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickAccessCode, setQuickAccessCode] = useState(() => generateNumericAccessCode(4));
  const [quickIsLeader, setQuickIsLeader] = useState(false);
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Add Courier Modal Form State
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAccessCode, setNewAccessCode] = useState(() => generateNumericAccessCode(4));
  const [newEmail, setNewEmail] = useState('');
  const [newIsLeader, setNewIsLeader] = useState(false);
  const [newVehicle, setNewVehicle] = useState('موتوسيكل بوكسر');
  const [newPlate, setNewPlate] = useState('ش ر ق 1111');
  const [newZone, setNewZone] = useState(
    FAQOUS_ZONES[0]?.name || 'شارع الدروس - ميدان التحرير'
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  const addModalRef = useDialogAccessibility(showAddModal, () =>
    setShowAddModal(false)
  );
  const assignModalRef = useDialogAccessibility(Boolean(assignModalCourier), () =>
    setAssignModalCourier(null)
  );

  // Map active orders by courier ID to detect delays (> 35 mins)
  const activeOrderByCourier = useMemo(() => {
    const map: Record<string, Order> = {};
    orders.forEach((o) => {
      if (
        o.courierId &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled' &&
        o.status !== 'rejected'
      ) {
        map[o.courierId] = o;
      }
    });
    return map;
  }, [orders]);

  // Compute Today / Week / Month sales & delivery fees per courier from real orders
  const courierSalesByPeriod = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfWeek = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const startOfMonth = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const stats: Record<
      string,
      {
        todayCount: number;
        todayTotal: number;
        todayFees: number;
        weekCount: number;
        weekTotal: number;
        weekFees: number;
        monthCount: number;
        monthTotal: number;
        monthFees: number;
      }
    > = {};

    couriers.forEach((c) => {
      stats[c.id] = {
        todayCount: 0,
        todayTotal: 0,
        todayFees: 0,
        weekCount: 0,
        weekTotal: 0,
        weekFees: 0,
        monthCount: 0,
        monthTotal: 0,
        monthFees: 0,
      };
    });

    orders.forEach((o) => {
      if (o.status !== 'delivered') return;
      const targetId =
        o.courierId ||
        couriers.find((c) => o.courierName && c.name === o.courierName)?.id;
      if (!targetId) return;
      if (!stats[targetId]) {
        stats[targetId] = {
          todayCount: 0,
          todayTotal: 0,
          todayFees: 0,
          weekCount: 0,
          weekTotal: 0,
          weekFees: 0,
          monthCount: 0,
          monthTotal: 0,
          monthFees: 0,
        };
      }
      const ts = new Date(o.createdAt).getTime();
      const total = Number(o.total) || 0;
      const fee = Number(o.deliveryFee) || 0;
      if (!Number.isNaN(ts)) {
        if (ts >= startOfToday) {
          stats[targetId].todayCount += 1;
          stats[targetId].todayTotal += total;
          stats[targetId].todayFees += fee;
        }
        if (ts >= startOfWeek) {
          stats[targetId].weekCount += 1;
          stats[targetId].weekTotal += total;
          stats[targetId].weekFees += fee;
        }
        if (ts >= startOfMonth) {
          stats[targetId].monthCount += 1;
          stats[targetId].monthTotal += total;
          stats[targetId].monthFees += fee;
        }
      }
    });

    return stats;
  }, [couriers, orders]);

  const counts = useMemo(() => {
    return {
      all: couriers.length,
      available: couriers.filter((c) => c.status === 'available').length,
      busy: couriers.filter((c) => c.status === 'busy').length,
      offline: couriers.filter((c) => c.status === 'offline').length,
    };
  }, [couriers]);

  const filteredCouriers = useMemo(() => {
    if (statusFilter === 'all') return couriers;
    return couriers.filter((c) => c.status === statusFilter);
  }, [couriers, statusFilter]);

  const handleQuickStatusChange = async (
    courier: DeliveryCourier,
    nextStatus: CourierStatus
  ) => {
    try {
      await updateCourierLocationAndStatus(courier.id, { status: nextStatus });
      recordAdminActivity(
        `تغيير حالة المندوب إلى «${COURIER_STATUS_LABELS[nextStatus]}»`,
        courier.name,
        actorName
      );
      onActivityLogged();
      onNotify(
        `تم تحديث حالة «${courier.name}» إلى ${COURIER_STATUS_LABELS[nextStatus]}`,
        'success'
      );
    } catch {
      onNotify('تعذر تحديث حالة المندوب.', 'error');
    }
  };

  const handleDeleteCourier = async (courier: DeliveryCourier) => {
    try {
      await deleteCourierById(courier.id);
      recordAdminActivity(
        'حذف مندوب',
        `${courier.name} (${courier.email || courier.code})`,
        actorName
      );
      onActivityLogged();
      onNotify(`تم حذف المندوب «${courier.name}» بنجاح`, 'success');
    } catch {
      onNotify('تعذر حذف المندوب.', 'error');
    }
  };

  const handleClearAllCouriers = async () => {
    try {
      await clearAllCouriers();
      recordAdminActivity('حذف جميع المناديب', 'تصفير قائمة المناديب', actorName);
      onActivityLogged();
      onNotify('تم حذف جميع المناديب بنجاح', 'success');
    } catch {
      onNotify('تعذر حذف المناديب.', 'error');
    }
  };

  const handleToggleCourierLeader = async (courier: DeliveryCourier) => {
    const nextIsLeader = !courier.isLeader;
    try {
      await setCourierLeaderRole(courier.id, nextIsLeader);
      recordAdminActivity(
        nextIsLeader ? 'تعيين قائد للمناديب' : 'إلغاء تعيين قائد المناديب',
        `${courier.name} (${courier.email || courier.code})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        nextIsLeader
          ? `تم تعيين «${courier.name}» قائداً للمناديب — يمكنه الآن رؤية مواقع جميع المناديب على الرادار ✓`
          : `تم إلغاء صلاحية القائد عن «${courier.name}» — يرى الآن موقعه فقط كباقي الطيارين`,
        'success'
      );
    } catch {
      onNotify('تعذر تحديث صلاحية القائد للمندوب.', 'error');
    }
  };

  const handleQuickAddByPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsQuickAdding(true);
    try {
      const created = await addCourierByPhoneAndCode({
        name: quickName.trim(),
        phone: quickPhone.trim(),
        accessCode: quickAccessCode.trim(),
        isLeader: quickIsLeader,
      });
      recordAdminActivity(
        'إضافة مندوب برقم الموبايل والكود',
        `${created.name} (${created.phone})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        `تم إضافة «${created.name}» بنجاح — كود الدخول: ${created.accessCode}`,
        'success'
      );
      setQuickName('');
      setQuickPhone('');
      setQuickAccessCode(generateNumericAccessCode(4));
      setQuickIsLeader(false);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر إضافة المندوب.',
        'error'
      );
    } finally {
      setIsQuickAdding(false);
    }
  };

  const handleAddCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const cleanPhone = newPhone.trim();
    const cleanEmail = newEmail.trim().toLowerCase();

    if (!cleanPhone && (!cleanEmail || !cleanEmail.includes('@'))) {
      nextErrors.phone = 'أدخل رقم الموبايل (١١ رقم) أو بريد جوجل على الأقل.';
    }
    if (!newName.trim() && cleanPhone) {
      nextErrors.name = 'يرجى إدخال اسم المندوب.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    try {
      const created = cleanPhone
        ? await addCourierByPhoneAndCode({
            name: newName.trim(),
            phone: cleanPhone,
            accessCode: newAccessCode.trim(),
            email: cleanEmail || undefined,
            vehicleDescription: newVehicle.trim() || 'موتوسيكل توصيل',
            plateNumber: newPlate.trim() || 'ش ر ق ١١١١',
            zoneName: newZone,
            isLeader: newIsLeader,
          })
        : await addCourierByEmail(cleanEmail, {
            name: newName.trim() || undefined,
            accessCode: newAccessCode.trim(),
            vehicleDescription: newVehicle.trim() || 'موتوسيكل توصيل',
            plateNumber: newPlate.trim() || 'ش ر ق ١١١١',
            zoneName: newZone,
            isLeader: newIsLeader,
          });
      recordAdminActivity(
        newIsLeader ? 'إضافة قائد مناديب جديد' : 'إضافة مندوب جديد',
        `${created.name} (${created.phone || created.email})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        `تم حفظ الكابتن «${created.name}» بنجاح (كود الدخول: ${created.accessCode || newAccessCode})`,
        'success'
      );
      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewAccessCode(generateNumericAccessCode(4));
      setNewEmail('');
      setNewIsLeader(false);
      setErrors({});
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر إضافة المندوب الجديد.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const assignableOrders = useMemo(
    () =>
      orders.filter(
        (o) => isOrderActive(o.status) && (!o.courierId || o.courierId === '')
      ),
    [orders]
  );

  const handleAssignSpecificOrder = async (
    courier: DeliveryCourier,
    order: Order
  ) => {
    setBusyOrderActionId(order.id);
    try {
      await assignCourierToOrder(order, courier, true);
      recordAdminActivity(
        `تعيين الطلب #${order.orderNumber} للمندوب «${courier.name}»`,
        order.storeName,
        actorName
      );
      onActivityLogged();
      setAssignModalCourier(null);
      onNotify(
        `تم تعيين الطلب #${order.orderNumber} إلى «${courier.name}»`,
        'success'
      );
    } catch {
      onNotify('تعذر تعيين الطلب للمندوب.', 'error');
    } finally {
      setBusyOrderActionId(null);
    }
  };

  const handleWithdrawActiveOrder = async (
    courier: DeliveryCourier,
    order: Order
  ) => {
    setBusyOrderActionId(order.id);
    try {
      await unassignCourierFromOrder(order, 'سحب الطلب من شاشة المناديب');
      recordAdminActivity(
        `سحب الطلب #${order.orderNumber} من «${courier.name}»`,
        order.storeName,
        actorName
      );
      onActivityLogged();
      onNotify(
        `تم سحب الطلب #${order.orderNumber} من «${courier.name}» وإتاحته لباقي المناديب`,
        'success'
      );
    } catch {
      onNotify('تعذر سحب الطلب من المندوب.', 'error');
    } finally {
      setBusyOrderActionId(null);
    }
  };

  const handleAdminSettleCash = async (
    courier: DeliveryCourier,
    cashInHand: number
  ) => {
    try {
      await recordCourierCashSettlement(
        courier.id,
        cashInHand,
        'توريد كاش معتمد من الإدارة',
        actorName
      );
      recordAdminActivity(
        `تسجيل توريد كاش (${cashInHand} ج.م)`,
        courier.name,
        actorName
      );
      onActivityLogged();
      onNotify(`تم تسجيل توريد ${cashInHand} ج.م من «${courier.name}»`, 'success');
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر تسجيل توريد الكاش.',
        'error'
      );
    }
  };

  const handleVerifyDocuments = async (courier: DeliveryCourier) => {
    await updateCourierProfileAndSettings(courier.id, {
      documents: {
        ...(courier.documents || {}),
        licenseStatus:
          courier.documents?.licenseImage ||
          courier.documents?.licenseStatus === 'uploaded'
            ? 'verified'
            : courier.documents?.licenseStatus || 'missing',
        nationalIdStatus:
          courier.documents?.nationalIdImage ||
          courier.documents?.nationalIdStatus === 'uploaded'
            ? 'verified'
            : courier.documents?.nationalIdStatus || 'missing',
      },
    });
    onNotify(`تم اعتماد مستندات «${courier.name}»`, 'success');
  };

  const leadersCount = useMemo(
    () => couriers.filter((c) => c.isLeader).length,
    [couriers]
  );

  return (
    <div className="space-y-4">
      {/* Privacy & Leader Role Banner */}
      <div className="bg-white rounded-[14px] border border-sand p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-brand-light text-brand flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[14px] font-bold text-ink">
                نظام خصوصية المواقع وصلاحية قائد المناديب
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-light text-brand">
                عزل تام لمواقع الطيارين
              </span>
            </div>
            <p className="text-[12px] text-ink-muted">
              لا يمكن لأي طيار عادي معرفة أو رؤية مكان أي طيار آخر نهائياً (يرى موقعه وطلباته فقط). فقط <strong>المدير</strong> و<strong>قائد المناديب المعيّن</strong> يمكنهما رؤية مواقع جميع المناديب على الرادار.
            </p>
          </div>
        </div>
        <div className="px-3.5 py-2 rounded-[10px] bg-paper border border-sand text-center shrink-0">
          <div className="text-[11px] text-ink-muted">قادة المناديب المعينون</div>
          <div className="text-[16px] font-bold font-mono text-brand">
            {leadersCount} قائد
          </div>
        </div>
      </div>

      {/* Top Sub-Tab Switcher: List vs Radar */}
      <div className="bg-white rounded-[14px] border border-sand p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubView('list')}
            className={`min-h-[44px] px-4 py-2 rounded-[8px] text-[15px] font-bold flex items-center gap-2 transition-colors ${
              subView === 'list'
                ? 'bg-brand text-white'
                : 'bg-paper text-ink-secondary hover:text-ink border border-sand'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            قائمة المناديب ({couriers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('radar')}
            className={`min-h-[44px] px-4 py-2 rounded-[8px] text-[15px] font-bold flex items-center gap-2 transition-colors ${
              subView === 'radar'
                ? 'bg-brand text-white'
                : 'bg-paper text-ink-secondary hover:text-ink border border-sand'
            }`}
          >
            <Radio className="w-4 h-4" />
            رادار المواقع الحية
          </button>
        </div>

        <div className="flex items-center gap-2">
          {couriers.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllCouriers}
              className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-hibiscus-soft hover:bg-hibiscus/20 text-hibiscus border border-hibiscus/30 text-[13px] font-bold flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              حذف كل المناديب
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setErrors({});
              setShowAddModal(true);
            }}
            className="min-h-[44px] px-4 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[13px] font-bold flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            إضافة مندوب بالتفاصيل
          </button>
        </div>
      </div>

      {/* Quick Add Courier by Phone + Access Code Bar */}
      <form
        onSubmit={handleQuickAddByPhone}
        className="bg-white rounded-[14px] border border-sand p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-[14px] font-bold text-ink">
              إضافة مندوب سريعاً برقم الموبايل وكود الدخول
            </h3>
            <p className="text-[12px] text-ink-muted">
              أدخل اسم المندوب ورقم موبايله وكود دخول من ٤ أرقام — يدخل المندوب مباشرة على حسابه من شاشة المندوب.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-wrap">
          <input
            type="text"
            required
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="اسم المندوب"
            aria-label="اسم المندوب"
            className="sm:w-44 min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] text-ink focus:outline-none focus:border-brand"
          />
          <input
            type="tel"
            dir="ltr"
            required
            value={quickPhone}
            onChange={(e) => setQuickPhone(e.target.value)}
            placeholder="01012345678"
            aria-label="رقم موبايل المندوب"
            className="flex-1 min-w-[150px] min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] font-mono text-ink text-right focus:outline-none focus:border-brand"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              dir="ltr"
              required
              maxLength={6}
              value={quickAccessCode}
              onChange={(e) =>
                setQuickAccessCode(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="كود الدخول"
              aria-label="كود دخول المندوب"
              className="w-28 min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[14px] font-mono font-bold text-center text-ink focus:outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => setQuickAccessCode(generateNumericAccessCode(4))}
              title="توليد كود جديد"
              className="min-h-[44px] px-2.5 rounded-[8px] bg-paper border border-sand text-ink-secondary hover:text-brand cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
          <label className="min-h-[44px] px-3 py-2 rounded-[8px] bg-paper border border-sand flex items-center gap-2 text-[13px] font-bold text-ink cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={quickIsLeader}
              onChange={(e) => setQuickIsLeader(e.target.checked)}
              className="w-4 h-4 accent-brand"
            />
            <Crown className="w-4 h-4 text-amber-600" />
            <span>قائد</span>
          </label>
          <button
            type="submit"
            disabled={isQuickAdding}
            className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isQuickAdding ? 'جاري الإضافة...' : 'إضافة المندوب'}</span>
          </button>
        </div>
      </form>

      {subView === 'radar' ? (
        <AdminCourierRadarTab
          couriers={couriers}
          orders={orders}
          onOpenCourierPortal={onOpenCourierPortal}
        />
      ) : (
        <div className="space-y-4">
          {/* Status Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: 'الكل', count: counts.all },
                { id: 'available', label: 'متاح', count: counts.available },
                { id: 'busy', label: 'في توصيلة', count: counts.busy },
                { id: 'offline', label: 'غير متصل', count: counts.offline },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[8px] text-[13px] font-bold flex items-center gap-2 shrink-0 border transition-colors ${
                    active
                      ? 'bg-ink text-white border-ink'
                      : 'bg-white text-ink-secondary border-sand hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[13px] ${
                      active ? 'bg-white/20 text-white' : 'bg-paper text-ink-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Couriers Cards Grid */}
          {filteredCouriers.length === 0 ? (
            <div className="bg-white rounded-[14px] border border-sand p-10 text-center space-y-2">
              <Bike className="w-10 h-10 text-ink-muted mx-auto stroke-[1.75]" />
              <p className="text-[17px] font-bold text-ink">
                لا يوجد مناديب مسجلين حالياً
              </p>
              <p className="text-[13px] text-ink-muted">
                أضف إيميل Google الخاص بالمندوب في الخانة بالأعلى ليتم التعرف عليه تلقائياً كمندوب عند تسجيل الدخول.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCouriers.map((courier) => {
                const activeOrder = activeOrderByCourier[courier.id];
                const activeOrderWait = activeOrder
                  ? getOrderWaitingMinutes(activeOrder.createdAt)
                  : 0;
                const isDelayed = activeOrder && activeOrderWait > 35;
                const periodStats = courierSalesByPeriod[courier.id] || {
                  todayCount: 0,
                  todayTotal: 0,
                  todayFees: 0,
                  weekCount: 0,
                  weekTotal: 0,
                  weekFees: 0,
                  monthCount: 0,
                  monthTotal: 0,
                  monthFees: 0,
                };

                const courierCompletedOrders = orders.filter(
                  (o) => o.courierId === courier.id && o.status === 'delivered'
                );
                const courierFinancials = computeCourierFinancials(
                  courierCompletedOrders,
                  courier
                );
                const hasUploadedDocs =
                  courier.documents?.licenseStatus === 'uploaded' ||
                  courier.documents?.nationalIdStatus === 'uploaded';

                return (
                  <article
                    key={courier.id}
                    className={`bg-white rounded-[14px] border p-4 space-y-3 ${
                      isDelayed
                        ? 'border-hibiscus'
                        : courier.isLeader
                        ? 'border-brand ring-1 ring-brand/25'
                        : 'border-sand'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-[17px] font-bold text-ink">
                            {courier.name}
                          </h3>
                          <span className="text-[12px] font-mono text-ink-muted">
                            #{courier.code}
                          </span>
                          {courier.accessCode && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F5EF] text-[#0B6B4C]">
                              <KeyRound className="w-3 h-3" />
                              <span>كود الدخول: {courier.accessCode}</span>
                            </span>
                          )}
                          {courier.isLeader ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-warning-light text-warning border border-sand">
                              <Crown className="w-3.5 h-3.5" />
                              <span>قائد المناديب</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-paper text-ink-muted border border-sand">
                              <Lock className="w-3 h-3" />
                              <span>مندوب</span>
                            </span>
                          )}
                          <span
                            className={`text-[12px] font-bold ${
                              courier.status === 'available'
                                ? 'text-success'
                                : courier.status === 'busy'
                                ? 'text-warning'
                                : 'text-ink-muted'
                            }`}
                          >
                            · {COURIER_STATUS_LABELS[courier.status]}
                          </span>
                        </div>
                        <p className="text-[13px] font-bold text-ink mt-1 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-brand" />
                            <span dir="ltr">{courier.phone}</span>
                          </span>
                          {courier.email && (
                            <span className="inline-flex items-center gap-1 text-ink-muted font-mono text-[12px]" dir="ltr">
                              <Mail className="w-3 h-3" />
                              <span>{courier.email}</span>
                            </span>
                          )}
                        </p>
                        <p className="text-[13px] text-ink-muted mt-1 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                          {courier.currentZone} • {courier.vehicleDescription} ({courier.plateNumber})
                        </p>
                      </div>

                      <div className="text-left shrink-0">
                        <p className="text-[15px] font-bold text-brand font-mono">
                          {periodStats.monthCount || courier.completedDeliveriesCount} توصيلة
                        </p>
                        <p className="text-[12px] text-ink-muted font-mono">
                          صافي أرباحه: {courierFinancials.totalCourierEarnings} ج.م
                        </p>
                      </div>
                    </div>

                    {/* Cash in Hand + Due to App + Quick Settlement */}
                    <div className="p-3 rounded-[12px] bg-[#FFF8EB] border border-[#F5DDA8] flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-4 flex-wrap">
                        <div>
                          <div className="text-[11px] font-bold text-[#855A10]">الكاش اللي في إيده</div>
                          <div className="text-[16px] font-extrabold text-[#92400E]">
                            {courierFinancials.cashInHand} ج.م
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-[#855A10]">للتطبيق</div>
                          <div className="text-[14px] font-bold text-[#17231E]">
                            {courierFinancials.dueToApp} ج.م
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-[#855A10]">مُورَّد سابقاً</div>
                          <div className="text-[14px] font-bold text-[#0B6B4C]">
                            {courierFinancials.settledCashAmount} ج.م
                          </div>
                        </div>
                      </div>

                      {courierFinancials.cashInHand > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAdminSettleCash(courier, courierFinancials.cashInHand)
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-[8px] bg-[#0B6B4C] text-white text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>تسجيل توريد الكاش</span>
                        </button>
                      )}
                    </div>

                    {/* Courier Sales & Cash Collection Breakdown (Today / Week / Month) */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-sand text-center">
                      <div className="bg-paper rounded-[8px] p-2 border border-sand/60">
                        <div className="text-[11px] text-ink-muted">تحصيل اليوم</div>
                        <div className="text-[14px] font-bold text-brand font-mono">
                          {periodStats.todayTotal} ج.م
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {periodStats.todayCount} طلب · أجر {periodStats.todayFees}
                        </div>
                      </div>
                      <div className="bg-paper rounded-[8px] p-2 border border-sand/60">
                        <div className="text-[11px] text-ink-muted">تحصيل الأسبوع</div>
                        <div className="text-[14px] font-bold text-ink font-mono">
                          {periodStats.weekTotal} ج.م
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {periodStats.weekCount} طلب · أجر {periodStats.weekFees}
                        </div>
                      </div>
                      <div className="bg-paper rounded-[8px] p-2 border border-sand/60">
                        <div className="text-[11px] text-ink-muted">تحصيل الشهر</div>
                        <div className="text-[14px] font-bold text-ink font-mono">
                          {periodStats.monthTotal} ج.م
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {periodStats.monthCount} طلب · أجر {periodStats.monthFees}
                        </div>
                      </div>
                    </div>

                    {/* Active Order + Direct Assign / Withdraw Controls */}
                    {activeOrder ? (
                      <div
                        className={`p-3 rounded-[10px] border flex items-center justify-between gap-2 flex-wrap ${
                          isDelayed
                            ? 'bg-hibiscus-soft border-hibiscus/30 text-hibiscus'
                            : 'bg-[#E8F5EF] border-[#B7DEC9] text-[#0B6B4C]'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[13px] font-bold">
                          {isDelayed ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 shrink-0" />
                          )}
                          <span>
                            طلب حالي #{activeOrder.orderNumber} ({activeOrder.storeName}) · منذ {activeOrderWait} د
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyOrderActionId === activeOrder.id}
                          onClick={() => handleWithdrawActiveOrder(courier, activeOrder)}
                          className="min-h-[36px] px-3 py-1 rounded-[8px] bg-white text-[#B91C1C] border border-[#F5C6C6] text-[12px] font-bold cursor-pointer hover:bg-[#FDF2F2]"
                        >
                          سحب الطلب من المندوب
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-[10px] bg-paper border border-sand">
                        <span className="text-[12px] font-bold text-ink-muted">
                          لا يوجد طلب معيّن حالياً لهذا المندوب
                        </span>
                        <div className="flex items-center gap-2">
                          {hasUploadedDocs && (
                            <button
                              type="button"
                              onClick={() => handleVerifyDocuments(courier)}
                              className="min-h-[34px] px-3 py-1 rounded-[8px] bg-[#E8F5EF] text-[#0B6B4C] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>اعتماد المستندات</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setAssignModalCourier(courier)}
                            className="min-h-[34px] px-3 py-1 rounded-[8px] bg-brand text-white text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-brand-deep"
                          >
                            <Bike className="w-3.5 h-3.5" />
                            <span>تعيين طلب للمندوب</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Quick Status Switcher + Leader Appointment + Contact + Delete Actions */}
                    <div className="pt-2 border-t border-sand flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(['available', 'busy', 'offline'] as CourierStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleQuickStatusChange(courier, st)}
                              className={`min-h-[40px] px-2.5 py-1 rounded-[8px] text-[13px] font-bold border transition-colors ${
                                courier.status === st
                                  ? 'bg-brand text-white border-brand'
                                  : 'bg-paper text-ink-secondary border-sand hover:text-ink'
                              }`}
                            >
                              {COURIER_STATUS_LABELS[st]}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleCourierLeader(courier)}
                          className={`min-h-[40px] px-2.5 py-1 rounded-[8px] text-[12px] font-bold border flex items-center gap-1 transition-colors ${
                            courier.isLeader
                              ? 'bg-warning-light text-warning border-sand'
                              : 'bg-paper text-ink-secondary border-sand hover:text-brand hover:border-brand'
                          }`}
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>
                            {courier.isLeader ? 'إلغاء تعيين القائد' : 'تعيين كقائد للمناديب'}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <a
                          href={`tel:${courier.phone}`}
                          aria-label={`اتصال بالمندوب ${courier.name}`}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-paper hover:bg-sand/60 text-ink text-[12px] font-bold flex items-center gap-1 border border-sand"
                        >
                          <Phone className="w-3.5 h-3.5 text-brand" />
                          اتصال
                        </a>
                        <a
                          href={`https://wa.me/${formatPhoneForWhatsApp(courier.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`واتساب المندوب ${courier.name}`}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-paper hover:bg-sand/60 text-ink text-[12px] font-bold flex items-center gap-1 border border-sand"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-brand" />
                          واتساب
                        </a>
                        <button
                          type="button"
                          onClick={() => onOpenCourierPortal(courier.id)}
                          aria-label={`فتح شاشة الكابتن ${courier.name}`}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-paper hover:bg-sand/60 text-ink-secondary hover:text-ink text-[12px] font-bold flex items-center gap-1 border border-sand"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          بوابة المندوب
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourier(courier)}
                          aria-label={`حذف المندوب ${courier.name}`}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-hibiscus-soft hover:bg-hibiscus/20 text-hibiscus border border-hibiscus/30 text-[12px] font-bold flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          حذف
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Courier Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={addModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-courier-title"
            className="bg-white rounded-[14px] border border-sand shadow-modal w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-sand">
              <h3 id="add-courier-title" className="text-[17px] font-bold text-ink">
                إضافة مندوب توصيل جديد
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCourier} className="space-y-3">
              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  اسم المندوب *
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                  }}
                  placeholder="مثال: كابتن محمد حسن"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
                />
                {errors.name && (
                  <p className="text-[13px] font-bold text-hibiscus mt-1">{errors.name}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-brand mb-1">
                    رقم الموبايل *
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={newPhone}
                    onChange={(e) => {
                      setNewPhone(e.target.value);
                      if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    placeholder="01012345678"
                    className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] text-ink text-right ${
                      errors.phone ? 'border-hibiscus' : 'border-brand'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-brand mb-1">
                    كود الدخول (٤ أرقام)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={6}
                    value={newAccessCode}
                    onChange={(e) =>
                      setNewAccessCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    className="w-full min-h-[44px] bg-paper border border-brand rounded-[8px] px-3.5 py-2 text-[15px] font-mono font-bold text-center text-ink"
                  />
                </div>
              </div>
              {errors.phone && (
                <p className="text-[13px] font-bold text-hibiscus">{errors.phone}</p>
              )}

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  البريد الإلكتروني لحساب جوجل (اختياري)
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="captain@gmail.com"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-mono text-ink text-right"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    المركبة
                  </label>
                  <input
                    type="text"
                    value={newVehicle}
                    onChange={(e) => setNewVehicle(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    رقم اللوحة
                  </label>
                  <input
                    type="text"
                    value={newPlate}
                    onChange={(e) => setNewPlate(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  المنطقة الحالية
                </label>
                <select
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[13px] text-ink"
                >
                  {FAQOUS_ZONES.map((z) => (
                    <option key={z.id} value={z.name}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="p-3 rounded-[10px] bg-paper border border-sand flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsLeader}
                  onChange={(e) => setNewIsLeader(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-brand"
                />
                <div className="text-[12px]">
                  <div className="font-bold text-ink flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5 text-amber-600" />
                    <span>تعيين هذا الكابتن كقائد على المندوبين</span>
                  </div>
                  <div className="text-ink-muted mt-0.5">
                    يسمح لقائد المندوبين فقط (مع المدير) برؤية أماكن جميع المناديب على الرادار.
                  </div>
                </div>
              </label>

              <div className="pt-3 border-t border-sand flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isSaving ? 'جاري الحفظ...' : 'إضافة المندوب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Order to Courier Modal */}
      {assignModalCourier && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={assignModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-order-courier-title"
            className="bg-white rounded-[16px] border border-sand shadow-modal w-full max-w-lg p-5 space-y-4 max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-sand">
              <div>
                <h3
                  id="assign-order-courier-title"
                  className="text-[17px] font-bold text-ink"
                >
                  تعيين طلب للمندوب: {assignModalCourier.name}
                </h3>
                <p className="text-[12px] text-ink-muted">
                  اختر طلباً غير معيّن لتسليمه مباشرة إلى {assignModalCourier.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalCourier(null)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 flex-1">
              {assignableOrders.length === 0 ? (
                <div className="p-6 text-center text-[14px] font-bold text-ink-muted">
                  لا توجد طلبات نشطة بانتظار التعيين حالياً.
                </div>
              ) : (
                assignableOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-[12px] border border-sand bg-paper flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[14px] font-extrabold text-ink truncate">
                        #{ord.orderNumber} • {ord.storeName}
                      </div>
                      <div className="text-[12px] text-ink-muted truncate">
                        العميل: {ord.customerName} — {ord.total} ج.م
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyOrderActionId === ord.id}
                      onClick={() =>
                        handleAssignSpecificOrder(assignModalCourier, ord)
                      }
                      className="min-h-[40px] px-3.5 py-2 rounded-[8px] bg-brand text-white text-[13px] font-bold shrink-0 cursor-pointer hover:bg-brand-deep disabled:opacity-50"
                    >
                      {busyOrderActionId === ord.id ? 'جاري التعيين...' : 'تعيين'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
