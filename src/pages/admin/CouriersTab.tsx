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
} from 'lucide-react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';
import {
  FAQOUS_ZONES,
  addCourierByEmail,
  deleteCourierById,
  clearAllCouriers,
  updateCourierLocationAndStatus,
  setCourierLeaderRole,
} from '../../services/courierService';
import { AdminCourierRadarTab } from '../../components/AdminCourierRadarTab';
import {
  formatPhoneForWhatsApp,
  getOrderWaitingMinutes,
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
  offline: 'غير متصل',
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

  // Quick Add by Email state
  const [quickEmail, setQuickEmail] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickIsLeader, setQuickIsLeader] = useState(false);
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Add Courier Modal Form State
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newIsLeader, setNewIsLeader] = useState(false);
  const [newVehicle, setNewVehicle] = useState('موتوسيكل بوكسر');
  const newPlate = 'ش ر ق 1111';
  const [newZone, setNewZone] = useState(
    FAQOUS_ZONES[0]?.name || 'شارع الدروس - ميدان التحرير'
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  const addModalRef = useDialogAccessibility(showAddModal, () =>
    setShowAddModal(false)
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

  const handleQuickAddByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = quickEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      onNotify('يرجى إدخال بريد جوجل إلكتروني صحيح (مثال: name@gmail.com)', 'error');
      return;
    }

    setIsQuickAdding(true);
    try {
      const created = await addCourierByEmail(cleanEmail, {
        name: quickName.trim() || undefined,
        isLeader: quickIsLeader,
      });
      recordAdminActivity(
        quickIsLeader ? 'إضافة قائد مناديب بالإيميل' : 'إضافة مندوب بالإيميل',
        `${created.name} (${cleanEmail})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        quickIsLeader
          ? `تم إضافة «${created.name}» كقائد للمناديب بالإيميل (${cleanEmail}) ✓`
          : `تم إضافة المندوب بالإيميل (${cleanEmail}) — سيتعرف عليه جوجل تلقائياً عند دخوله ✓`,
        'success'
      );
      setQuickEmail('');
      setQuickName('');
      setQuickIsLeader(false);
    } catch {
      onNotify('تعذر إضافة المندوب بالإيميل.', 'error');
    } finally {
      setIsQuickAdding(false);
    }
  };

  const handleAddCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      nextErrors.email = 'يرجى إدخال البريد الإلكتروني لحساب جوجل (Gmail) للمندوب.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    try {
      const created = await addCourierByEmail(cleanEmail, {
        name: newName.trim() || undefined,
        phone: newPhone.trim() || undefined,
        vehicleDescription: newVehicle.trim() || 'موتوسيكل توصيل',
        plateNumber: newPlate.trim() || 'ش ر ق 0000',
        zoneName: newZone,
        isLeader: newIsLeader,
      });
      recordAdminActivity(
        newIsLeader ? 'إضافة قائد مناديب جديد' : 'إضافة مندوب جديد',
        `${created.name} (${cleanEmail})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        newIsLeader
          ? `تم إضافة الكابتن «${created.name}» كقائد للمناديب وربطه بإيميل (${cleanEmail})`
          : `تم إضافة الكابتن «${created.name}» وربطه بإيميل (${cleanEmail})`,
        'success'
      );
      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setNewIsLeader(false);
      setErrors({});
    } catch {
      onNotify('تعذر إضافة المندوب الجديد.', 'error');
    } finally {
      setIsSaving(false);
    }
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

      {/* Quick Add Courier by Google Email Bar */}
      <form
        onSubmit={handleQuickAddByEmail}
        className="bg-white rounded-[14px] border border-sand p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-[14px] font-bold text-ink">
              إضافة مندوب أو قائد مناديب سريعاً من خلال إيميل Google
            </h3>
            <p className="text-[12px] text-ink-muted">
              أدخل بريد Gmail الخاص بالمندوب، وبمجرد تسجيل دخوله بحساب Google سيتعرف عليه النظام تلقائياً ويفتح له بوابة المندوب.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="email"
            dir="ltr"
            required
            value={quickEmail}
            onChange={(e) => setQuickEmail(e.target.value)}
            placeholder="courier.email@gmail.com"
            aria-label="البريد الإلكتروني لحساب جوجل للمندوب"
            className="flex-1 min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] font-mono text-ink text-right focus:outline-none focus:border-brand"
          />
          <input
            type="text"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="اسم المندوب (اختياري - يُجلب من جوجل)"
            aria-label="اسم المندوب اختياري"
            className="sm:w-56 min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] text-ink focus:outline-none focus:border-brand"
          />
          <label className="min-h-[44px] px-3 py-2 rounded-[8px] bg-paper border border-sand flex items-center gap-2 text-[13px] font-bold text-ink cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={quickIsLeader}
              onChange={(e) => setQuickIsLeader(e.target.checked)}
              className="w-4 h-4 accent-brand"
            />
            <Crown className="w-4 h-4 text-amber-600" />
            <span>قائد للمناديب</span>
          </label>
          <button
            type="submit"
            disabled={isQuickAdding}
            className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{isQuickAdding ? 'جاري الإضافة...' : 'إضافة بالإيميل'}</span>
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
                            {courier.code}
                          </span>
                          {courier.isLeader ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-warning-light text-warning border border-sand">
                              <Crown className="w-3.5 h-3.5" />
                              <span>قائد المناديب (يرى مواقع الكباتن)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-paper text-ink-muted border border-sand">
                              <Lock className="w-3 h-3" />
                              <span>طيار (يرى موقعه فقط)</span>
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
                        {courier.email && (
                          <p
                            className="text-[12px] font-mono font-bold text-brand mt-1 flex items-center gap-1"
                            dir="ltr"
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span>{courier.email}</span>
                          </p>
                        )}
                        <p className="text-[13px] text-ink-muted mt-1 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                          {courier.currentZone} • {courier.vehicleDescription}
                        </p>
                      </div>

                      <div className="text-left shrink-0">
                        <p className="text-[15px] font-bold text-brand font-mono">
                          {periodStats.monthCount || courier.completedDeliveriesCount} توصيلة
                        </p>
                        <p className="text-[12px] text-ink-muted font-mono">
                          أجر التوصيل: {periodStats.monthFees || courier.totalEarnings} ج.م
                        </p>
                      </div>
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

                    {/* Active Order / Delay Alert */}
                    {activeOrder && (
                      <div
                        className={`p-2.5 rounded-[8px] border flex items-center justify-between gap-2 ${
                          isDelayed
                            ? 'bg-hibiscus-soft border-hibiscus/30 text-hibiscus'
                            : 'bg-paper border-sand text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[13px] font-bold">
                          {isDelayed ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-brand shrink-0" />
                          )}
                          <span>
                            طلب حالي #{activeOrder.orderNumber} ({activeOrder.storeName})
                          </span>
                        </div>
                        <span className="text-[13px] font-bold">
                          منذ {activeOrderWait} د
                        </span>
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
                إضافة مندوب توصيل جديد بالإيميل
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
                <label className="block text-[13px] font-bold text-brand mb-1">
                  البريد الإلكتروني لحساب Google (Gmail) للمندوب *
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={newEmail}
                  onChange={(e) => {
                    setNewEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="captain@gmail.com"
                  className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] font-mono text-ink text-right ${
                    errors.email ? 'border-hibiscus' : 'border-brand'
                  }`}
                />
                <p className="text-[12px] text-ink-muted mt-1">
                  بمجرد تسجيل دخول المندوب بحساب جوجل هذا، يتعرف عليه النظام تلقائياً كمندوب ويفتح له صفحته.
                </p>
                {errors.email && (
                  <p className="text-[13px] font-bold text-hibiscus mt-1">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  اسم الكابتن (اختياري — يُجلب تلقائياً من حساب جوجل)
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: كابتن محمد حسن"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink"
                />
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  رقم الموبايل (اختياري)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="01012345678"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink text-right"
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
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                  />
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
                    يسمح لقائد المندوبين فقط (مع المدير) برؤية أماكن جميع المناديب على الرادار، بينما لا يرى الطيار العادي سوى موقعه فقط.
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
    </div>
  );
};
