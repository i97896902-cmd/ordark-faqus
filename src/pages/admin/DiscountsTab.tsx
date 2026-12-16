import React, { useEffect, useMemo, useState } from 'react';
import {
  Percent,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Power,
  Store as StoreIcon,
  Package,
  Calendar,
  TrendingUp,
  AlertCircle,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  Discount,
  DiscountLifecycleStatus,
  DiscountScope,
  Order,
  Product,
  Store,
} from '../../types';
import { getAllProducts, getProductsByStore } from '../../services/productService';
import { INITIAL_PRODUCTS } from '../../data/initialData';
import {
  createDiscount,
  deleteDiscount,
  isSeededFallbackDiscount,
  SaveDiscountInput,
  toggleDiscountStatus,
  updateDiscount,
} from '../../services/discountService';
import { useDiscounts } from '../../context/DiscountContext';
import {
  computeDiscountsAnalytics,
  roundCurrencyEgp,
} from '../../../shared';
import { recordAdminActivity } from './adminConstants';

interface DiscountsTabProps {
  stores: Store[];
  orders: Order[];
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

type StatusFilter = 'all' | DiscountLifecycleStatus;

const STATUS_META: Record<
  DiscountLifecycleStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'نشط الآن',
    className: 'bg-[#E8F5EF] text-[#0B6B4C] border border-[#0B6B4C]/25',
  },
  scheduled: {
    label: 'مجدول',
    className: 'bg-[#FEF6E6] text-[#B45309] border border-[#E59E1B]/40',
  },
  expired: {
    label: 'منتهي',
    className: 'bg-[#F3F5F4] text-[#6C7C74] border border-[#DDE3DC]',
  },
  inactive: {
    label: 'موقوف',
    className: 'bg-[#FDF0F1] text-[#C82333] border border-[#F3D1D5]',
  },
};

function toDateTimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatArabicDateTime(iso?: string): string {
  if (!iso) return 'غير محدد';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'غير محدد';
  return d.toLocaleString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DiscountsTab: React.FC<DiscountsTabProps> = ({
  stores,
  orders,
  actorName,
  onNotify,
  onActivityLogged,
}) => {
  const { discounts, nowMs, discountsLoadState } = useDiscounts();
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Form Modal / Editor state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scope, setScope] = useState<DiscountScope>('store');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(() => stores[0]?.id || '');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [percentage, setPercentage] = useState<string>('20');
  const [title, setTitle] = useState<string>('');
  const [startsAt, setStartsAt] = useState<string>('');
  const [endsAt, setEndsAt] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getAllProducts()
      .then((list) => {
        if (mounted && Array.isArray(list) && list.length > 0) {
          setProducts(list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isEditorOpen || !selectedStoreId) return;
    let mounted = true;
    getProductsByStore(selectedStoreId)
      .then((storeList) => {
        if (!mounted || !Array.isArray(storeList) || storeList.length === 0) return;
        setProducts((prev) => {
          const map = new Map<string, Product>(prev.map((p) => [p.id, p]));
          for (const p of storeList) {
            map.set(p.id, p);
          }
          return Array.from(map.values());
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isEditorOpen, selectedStoreId]);

  useEffect(() => {
    const firstStore = stores[0];
    if (!selectedStoreId && firstStore) {
      setSelectedStoreId(firstStore.id);
    }
  }, [stores, selectedStoreId]);

  const storeProducts = useMemo(
    () => products.filter((p) => p.storeId === selectedStoreId),
    [products, selectedStoreId]
  );

  useEffect(() => {
    if (scope === 'product') {
      const existsInStore = storeProducts.some((p) => p.id === selectedProductId);
      if (!existsInStore) {
        setSelectedProductId(storeProducts[0]?.id || '');
      }
    }
  }, [scope, storeProducts, selectedProductId]);

  const analytics = useMemo(
    () => computeDiscountsAnalytics(discounts, products, orders, nowMs),
    [discounts, products, orders, nowMs]
  );

  const filteredStats = useMemo(() => {
    if (statusFilter === 'all') return analytics.perDiscountStats;
    return analytics.perDiscountStats.filter((item) => item.status === statusFilter);
  }, [analytics.perDiscountStats, statusFilter]);

  const openCreateForm = () => {
    const defaultStore = stores[0]?.id || '';
    setEditingId(null);
    setScope('store');
    setSelectedStoreId(defaultStore);
    const defaultProds = products.filter((p) => p.storeId === defaultStore);
    setSelectedProductId(defaultProds[0]?.id || '');
    setPercentage('20');
    setTitle('');
    setStartsAt('');
    setEndsAt('');
    setIsActive(true);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditForm = (rule: Discount) => {
    setEditingId(rule.id);
    setScope(rule.scope);
    setSelectedStoreId(rule.storeId);
    setSelectedProductId(rule.productId || '');
    setPercentage(String(rule.percentage));
    setTitle(rule.title);
    setStartsAt(toDateTimeLocalValue(rule.startsAt));
    setEndsAt(toDateTimeLocalValue(rule.endsAt));
    setIsActive(rule.isActive);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const previewSampleProduct = useMemo(() => {
    if (scope === 'product') {
      return storeProducts.find((p) => p.id === selectedProductId) || null;
    }
    return storeProducts.find((p) => p.isAvailable !== false) || storeProducts[0] || null;
  }, [scope, storeProducts, selectedProductId]);

  const normalizeDigits = (val: string) =>
    val
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[^\d.]/g, '');

  const parsedPct = Math.max(0, Math.min(100, Number(normalizeDigits(percentage)) || 0));
  const sampleOriginalPrice = previewSampleProduct?.price || 200;
  const sampleFinalPrice = roundCurrencyEgp(sampleOriginalPrice * (1 - parsedPct / 100));

  const handleSaveDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const storeObj = stores.find((s) => s.id === selectedStoreId);
    if (!storeObj) {
      setFormError('يرجى اختيار المطعم أولاً.');
      return;
    }

    const productObj =
      scope === 'product'
        ? storeProducts.find((p) => p.id === selectedProductId)
        : undefined;

    if (scope === 'product' && !productObj) {
      setFormError('يرجى اختيار المنتج المطلوب تطبيق الخصم عليه.');
      return;
    }

    const payload: SaveDiscountInput = {
      title: title.trim() || undefined,
      scope,
      storeId: storeObj.id,
      storeName: storeObj.arabicName || storeObj.name,
      ...(scope === 'product' && productObj
        ? { productId: productObj.id, productName: productObj.name }
        : {}),
      percentage: Number(normalizeDigits(percentage)),
      isActive,
      startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
      endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
      createdBy: actorName,
    };

    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateDiscount(editingId, payload);
        recordAdminActivity('تعديل خصم', `${updated.title} (${updated.percentage}%)`, actorName);
        onNotify('تم تحديث الخصم بنجاح ✓', 'success');
      } else {
        const created = await createDiscount(payload);
        recordAdminActivity('إنشاء خصم جديد', `${created.title} (${created.percentage}%)`, actorName);
        onNotify('تم إنشاء الخصم وتفعيله بنجاح ✓', 'success');
      }
      onActivityLogged();
      setIsEditorOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ بيانات الخصم.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: Discount) => {
    setBusyId(rule.id);
    try {
      const nextState = !rule.isActive;
      await toggleDiscountStatus(rule.id, nextState);
      recordAdminActivity(
        nextState ? 'تفعيل خصم' : 'إيقاف خصم',
        `${rule.title} (${rule.percentage}%)`,
        actorName
      );
      onActivityLogged();
      onNotify(nextState ? 'تم تفعيل الخصم ✓' : 'تم إيقاف الخصم مؤقتاً', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة الخصم.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (rule: Discount) => {
    setBusyId(rule.id);
    try {
      await deleteDiscount(rule.id);
      recordAdminActivity('حذف خصم', `${rule.title} (${rule.percentage}%)`, actorName);
      onActivityLogged();
      setConfirmDeleteId(null);
      onNotify('تم حذف الخصم بنجاح', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الخصم.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white rounded-[14px] border border-[#E5EAE7] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-ink flex items-center gap-2">
            <Percent className="w-5 h-5 text-brand" />
            <span>إدارة الخصومات والعروض التلقائية</span>
          </h2>
          <p className="text-[13px] text-ink-muted mt-0.5">
            أنشئ خصومات على المطعم بالكامل أو على منتجات محددة مع جدولة المواعيد ومنع التداخل التلقائي.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="min-h-[44px] px-4 py-2 rounded-[10px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إنشاء خصم جديد</span>
        </button>
      </div>

      {/* Analytics KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[12px] text-ink-muted font-medium">الخصومات النشطة الآن</div>
          <div className="text-[24px] font-bold text-[#0B6B4C] font-mono mt-1">
            {analytics.activeDiscountsCount}
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            من إجمالي {analytics.totalDiscounts} خصم مسجّل
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[12px] text-ink-muted font-medium">المنتجات المخفضة حالياً</div>
          <div className="text-[24px] font-bold text-ink font-mono mt-1">
            {analytics.discountedProductsCount}
          </div>
          <div className="text-[12px] text-ink-muted mt-1">منتج متاح يظهر بسعر مخفّض</div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[12px] text-ink-muted font-medium">إجمالي قيمة الخصومات الممنوحة</div>
          <div className="text-[24px] font-bold text-[#C82333] font-mono mt-1">
            {analytics.totalDiscountValueGranted.toLocaleString('ar-EG')}{' '}
            <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">موفّرة للعملاء عبر الطلبات</div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[12px] text-ink-muted font-medium">حالة الجداول الزمنية</div>
          <div className="flex items-center gap-3 mt-1.5 text-[13px] font-bold">
            <span className="text-[#B45309]">{analytics.scheduledDiscountsCount} مجدول</span>
            <span className="text-[#6C7C74]">·</span>
            <span className="text-[#6C7C74]">{analytics.expiredDiscountsCount} منتهي</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1.5">
            {analytics.inactiveDiscountsCount} موقوف يدوياً
          </div>
        </div>
      </div>

      {/* Create / Edit Form Card */}
      {isEditorOpen && (
        <form
          onSubmit={handleSaveDiscount}
          className="bg-white rounded-[14px] border-2 border-brand/30 p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E5EAE7]">
            <h3 className="text-[16px] font-bold text-ink">
              {editingId ? 'تعديل خصم قائم' : 'إنشاء خصم جديد'}
            </h3>
            <button
              type="button"
              onClick={() => setIsEditorOpen(false)}
              aria-label="إغلاق نموذج الخصم"
              className="w-9 h-9 rounded-[8px] border border-[#E5EAE7] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[#FDF0F1] border border-[#F3D1D5] text-[#C82333] text-[13px] font-bold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Scope Selector */}
          <div className="space-y-1.5">
            <label className="block text-[13px] font-bold text-ink-secondary">
              نوع الخصم
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setScope('store')}
                className={`min-h-[48px] px-4 py-2.5 rounded-[10px] border text-start flex items-center gap-2.5 cursor-pointer transition-colors ${
                  scope === 'store'
                    ? 'border-brand bg-brand-light text-brand font-bold'
                    : 'border-[#E5EAE7] bg-paper text-ink'
                }`}
              >
                <StoreIcon className="w-4 h-4 shrink-0" />
                <div>
                  <div className="text-[14px]">خصم على المطعم بالكامل</div>
                  <div className="text-[11px] opacity-80">
                    يطبق تلقائياً على جميع المنتجات النشطة بالمطعم
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setScope('product')}
                className={`min-h-[48px] px-4 py-2.5 rounded-[10px] border text-start flex items-center gap-2.5 cursor-pointer transition-colors ${
                  scope === 'product'
                    ? 'border-brand bg-brand-light text-brand font-bold'
                    : 'border-[#E5EAE7] bg-paper text-ink'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <div>
                  <div className="text-[14px]">خصم على منتج محدد</div>
                  <div className="text-[11px] opacity-80">
                    اختر وجبة أو صنف محدد من منيو المطعم
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Store Picker */}
            <div>
              <label
                htmlFor="discount-store-select"
                className="block text-[13px] font-bold text-ink-secondary mb-1"
              >
                المطعم / المتجر
              </label>
              <select
                id="discount-store-select"
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 text-[14px] font-bold text-ink"
              >
                {stores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.arabicName || st.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Product Picker (when scope === 'product') */}
            {scope === 'product' && (
              <div>
                <label
                  htmlFor="discount-product-select"
                  className="block text-[13px] font-bold text-ink-secondary mb-1"
                >
                  المنتج المستهدف
                </label>
                <select
                  id="discount-product-select"
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 text-[14px] font-bold text-ink"
                >
                  {storeProducts.length === 0 ? (
                    <option value="">لا توجد منتجات لهذا المتجر</option>
                  ) : (
                    storeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.price} ج.م)
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {/* Discount Percentage */}
            <div>
              <label
                htmlFor="discount-percentage-input"
                className="block text-[13px] font-bold text-ink-secondary mb-1"
              >
                نسبة الخصم (%) — من 1 إلى 100
              </label>
              <input
                id="discount-percentage-input"
                type="number"
                min={1}
                max={100}
                step="1"
                required
                dir="ltr"
                value={percentage}
                onChange={(e) => setPercentage(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 text-[15px] font-mono font-bold text-ink text-end"
              />
            </div>

            {/* Title */}
            <div className={scope === 'product' ? 'sm:col-span-2 lg:col-span-3' : ''}>
              <label
                htmlFor="discount-title-input"
                className="block text-[13px] font-bold text-ink-secondary mb-1"
              >
                اسم / عنوان الخصم (اختياري)
              </label>
              <input
                id="discount-title-input"
                type="text"
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: خصم نهاية الأسبوع أو عرض الافتتاح"
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 text-[14px] text-ink"
              />
            </div>
          </div>

          {/* Start & End Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="discount-starts-at"
                className="block text-[13px] font-bold text-ink-secondary mb-1"
              >
                تاريخ ووقت البداية (اختياري — اتركه فارغاً للتفعيل فوراً)
              </label>
              <input
                id="discount-starts-at"
                type="datetime-local"
                dir="ltr"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 text-[13px] font-mono text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="discount-ends-at"
                className="block text-[13px] font-bold text-ink-secondary mb-1"
              >
                تاريخ ووقت النهاية (اختياري — اتركه فارغاً للاستمرار)
              </label>
              <input
                id="discount-ends-at"
                type="datetime-local"
                dir="ltr"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 text-[13px] font-mono text-ink"
              />
            </div>
          </div>

          {/* Live Price Preview + Active Toggle */}
          <div className="p-3.5 rounded-[12px] bg-[#F8FAF9] border border-[#E5EAE7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[13px] space-y-0.5 tabular-nums">
              <div className="font-bold text-ink">
                معاينة السعر{' '}
                {previewSampleProduct ? `(${previewSampleProduct.name})` : '(مثال حسابي)'}:
              </div>
              <div className="flex items-center gap-2">
                <span className="text-ink-muted line-through">{sampleOriginalPrice} ج.م</span>
                <span className="text-ink-muted">←</span>
                <span className="text-[16px] font-extrabold text-[#0B6B4C]">
                  {sampleFinalPrice} ج.م
                </span>
                <span className="text-[12px] font-bold text-[#C82333]">
                  (توفير {roundCurrencyEgp(sampleOriginalPrice - sampleFinalPrice)} ج.م — خصم{' '}
                  {parsedPct}%)
                </span>
              </div>
              <div className="text-[11px] text-ink-muted">
                ملاحظة: في حال وجود خصم عام للمطعم وخصم خاص على نفس المنتج، يطبّق النظام الخصم الأعلى فقط دون جمعهما.
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-5 h-5 accent-[#0B6B4C]"
              />
              <span className="text-[14px] font-bold text-ink">تفعيل الخصم</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5EAE7]">
            <button
              type="button"
              onClick={() => setIsEditorOpen(false)}
              className="min-h-[42px] px-4 rounded-[8px] bg-paper border border-sand text-[13px] font-bold text-ink cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'حفظ وتطبيق الخصم'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-[12px] border border-[#E5EAE7]">
        {(
          [
            { id: 'all', label: `الكل (${analytics.totalDiscounts})` },
            { id: 'active', label: `النشطة (${analytics.activeDiscountsCount})` },
            { id: 'scheduled', label: `المجدولة (${analytics.scheduledDiscountsCount})` },
            { id: 'expired', label: `المنتهية (${analytics.expiredDiscountsCount})` },
            { id: 'inactive', label: `الموقوفة (${analytics.inactiveDiscountsCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-[8px] text-[13px] font-bold transition-colors cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-[#0B6B4C] text-white'
                : 'text-[#4A5A52] hover:bg-[#F3F5F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Load failure banner: a failed read is not an empty list */}
      {discountsLoadState.error && (
        <div
          role="alert"
          className="rounded-[12px] bg-[#FDF0F1] border border-[#F3D1D5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-[#C82333] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-[14px] font-bold text-[#C82333]">
                تعذّر تحميل قائمة الخصومات من قاعدة البيانات
              </div>
              <p className="text-[13px] text-[#7A2A32] leading-relaxed">
                {discountsLoadState.error} هذه مشكلة في قراءة البيانات، وليست حذفاً لها.
                {discountsLoadState.usingSeededFallback
                  ? ' القائمة المعروضة الآن هي حملة احتياطية مكتوبة داخل الكود (وليست سجلات محفوظة)، وتُعرض للعملاء فقط حتى تعود القراءة من قاعدة البيانات. لا يمكن تعديلها أو حذفها من هنا.'
                  : !discountsLoadState.hasLoadedFromRemote &&
                    ' القائمة المعروضة الآن تعرض فقط الخصومات التي أُنشئت من هذا المتصفح.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-[8px] bg-[#C82333] hover:bg-[#a81c2a] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {/* Discounts List */}
      {filteredStats.length === 0 ? (
        <div className="bg-white rounded-[14px] border border-[#E5EAE7] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#F3F5F4] text-ink-muted flex items-center justify-center mx-auto">
            <Percent className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[16px] font-bold text-ink">
              {discountsLoadState.error
                ? 'قائمة الخصومات غير متاحة الآن'
                : 'لا توجد خصومات في هذا القسم حالياً'}
            </h3>
            <p className="text-[13px] text-ink-muted">
              اضغط على «إنشاء خصم جديد» لإضافة عرض على مطعم بالكامل أو على منتج محدد.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[40px] px-4 rounded-[8px] bg-brand text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أول خصم</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStats.map(
            ({ discount, status, affectedProductsCount, ordersCount, totalSavingsGranted }) => {
              const meta = STATUS_META[status];
              const isSeeded = isSeededFallbackDiscount(discount.id);
              const isBusy = busyId === discount.id || isSeeded;
              return (
                <article
                  key={discount.id}
                  className="bg-white rounded-[14px] border border-[#E5EAE7] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-hibiscus text-white text-[13px] font-extrabold tabular-nums">
                        خصم {discount.percentage}%
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-bold ${meta.className}`}>
                        {meta.label}
                      </span>
                      {isSeeded && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FEF6E6] border border-[#E59E1B]/40 text-[#B45309] text-[12px] font-bold">
                          بيانات احتياطية (كود)
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F3F5F4] text-ink text-[12px] font-bold inline-flex items-center gap-1">
                        {discount.scope === 'store' ? (
                          <>
                            <StoreIcon className="w-3.5 h-3.5 text-brand" />
                            <span>على المطعم بالكامل</span>
                          </>
                        ) : (
                          <>
                            <Package className="w-3.5 h-3.5 text-brand" />
                            <span>على منتج محدد</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[16px] font-bold text-ink">{discount.title}</h3>
                      <p className="text-[13px] text-ink-muted">
                        المطعم: <span className="font-bold text-ink">{discount.storeName}</span>
                        {discount.scope === 'product' && discount.productName && (
                          <>
                            {' · '}المنتج:{' '}
                            <span className="font-bold text-brand">{discount.productName}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Package className="w-3.5 h-3.5 text-brand" />
                        <span>
                          المنتجات المستفيدة:{' '}
                          <strong className="text-ink">{affectedProductsCount}</strong>
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-brand" />
                        <span>
                          الطلبات المستفيدة:{' '}
                          <strong className="text-ink">{ordersCount}</strong> (
                          <strong className="text-[#0B6B4C]">{totalSavingsGranted} ج.م</strong> موفّرة)
                        </span>
                      </span>

                      {(discount.startsAt || discount.endsAt) && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-ink-muted" />
                          <span>
                            {discount.startsAt ? `من ${formatArabicDateTime(discount.startsAt)}` : 'يبدأ فوراً'}
                            {discount.endsAt ? ` إلى ${formatArabicDateTime(discount.endsAt)}` : ''}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(discount)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-[8px] border text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        discount.isActive
                          ? 'bg-[#FEF6E6] border-[#E59E1B]/40 text-[#B45309]'
                          : 'bg-[#E8F5EF] border-[#0B6B4C]/30 text-[#0B6B4C]'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      <span>{discount.isActive ? 'إيقاف' : 'تفعيل'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditForm(discount)}
                      className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#F3F5F4] hover:bg-[#E6EBE8] border border-[#DDE3DC] text-[13px] font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                      <span>تعديل</span>
                    </button>

                    {confirmDeleteId === discount.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(discount)}
                          className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#C82333] text-white text-[13px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-[#F3F5F4] text-ink text-[12px] font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(discount.id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#FDF0F1] border border-[#F3D1D5] text-[#C82333] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            }
          )}
        </div>
      )}

      {/* Top Discounted Products Table */}
      <section className="bg-white rounded-[14px] border border-[#E5EAE7] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E5EAE7] flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-ink flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand" />
            <span>المنتجات الأكثر استفادة من الخصومات</span>
          </h3>
          <span className="text-[12px] text-ink-muted">
            مرتبة حسب إجمالي قيمة الخصم الممنوح
          </span>
        </div>

        {analytics.topDiscountedProducts.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-ink-muted">
            ستظهر هنا بيانات المنتجات الأكثر طلباً بالخصومات فور إتمام طلبات مخفّضة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-right border-collapse">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E5EAE7] text-[12px] font-bold text-ink-muted">
                  <th className="py-2.5 px-4">المنتج</th>
                  <th className="py-2.5 px-3">المطعم</th>
                  <th className="py-2.5 px-3">الكمية المباعة</th>
                  <th className="py-2.5 px-3">عدد الطلبات</th>
                  <th className="py-2.5 px-4">إجمالي الخصم الممنوح</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAE7] text-[13px] tabular-nums">
                {analytics.topDiscountedProducts.map((item) => (
                  <tr key={item.productId} className="hover:bg-[#F8FAF9]">
                    <td className="py-2.5 px-4 font-bold text-ink">{item.productName}</td>
                    <td className="py-2.5 px-3 text-ink-muted">{item.storeName}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-ink">
                      {item.quantitySold}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-ink-muted">{item.ordersCount}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#0B6B4C]">
                      {item.totalSavingsGranted.toLocaleString('ar-EG')} ج.م
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
