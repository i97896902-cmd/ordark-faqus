import React, { useState, useEffect } from 'react';
import {
  User,
  MapPin,
  ShoppingBag,
  Heart,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  LogOut,
  KeyRound,
  Lock,
  BellRing,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Order, OrderReview, Store as StoreType } from '../types';
import {
  subscribeCustomerOrders,
  getOrderDeliveryPin,
  isOrderPrepaid,
} from '../services/orderService';
import { getReviewByOrderId } from '../services/reviewService';
import { StoreCard } from '../components/StoreCard';
import { OrderReviewModal } from '../components/OrderReviewModal';
import { ORDER_STATUS_VISUAL_META } from '../components/CustomerOrderNotificationCenter';
import { useInputFocusScroll } from '../hooks/useVisualViewport';

interface UserProfilePageProps {
  stores: StoreType[];
  initialTab?: TabType;
  justUpdatedOrderId?: string | null;
  onSelectStore: (store: StoreType) => void;
  onTrackOrder: (order: Order) => void;
  onReorder: (order: Order) => void;
  onOpenAuth: () => void;
}

type TabType = 'orders' | 'favorites' | 'addresses' | 'account';

export const UserProfilePage: React.FC<UserProfilePageProps> = ({
  stores,
  initialTab = 'orders',
  justUpdatedOrderId = null,
  onSelectStore,
  onTrackOrder,
  onReorder,
  onOpenAuth,
}) => {
  const {
    userProfile,
    isAdmin,
    logout,
    updateProfileDetails,
    addAddress,
    deleteAddress,
  } = useAuth();

  const handleInputFocus = useInputFocusScroll();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [reviewsByOrderId, setReviewsByOrderId] = useState<Record<string, OrderReview>>({});
  const [reviewingOrder, setReviewingOrder] = useState<Order | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Address modal form states
  const [newTitle, setNewTitle] = useState('المنزل');
  const [newCity, setNewCity] = useState('فاقوس');
  const [newDistrict, setNewDistrict] = useState('شارع الدروس');
  const [newStreet, setNewStreet] = useState('');
  const [newBuilding, setNewBuilding] = useState('');
  const [newPhone, setNewPhone] = useState(userProfile?.phoneNumber || '');

  // Edit user profile states
  const [editName, setEditName] = useState(userProfile?.displayName || '');
  const [editPhone, setEditPhone] = useState(userProfile?.phoneNumber || '');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync edit form with current userProfile
  useEffect(() => {
    if (userProfile) {
      if (userProfile.displayName) setEditName(userProfile.displayName);
      if (userProfile.phoneNumber) {
        setEditPhone(userProfile.phoneNumber);
        setNewPhone(userProfile.phoneNumber);
      }
    }
  }, [userProfile]);

  // Listen to customer orders (including guest orders placed on this device)
  useEffect(() => {
    const uid = userProfile?.uid || 'guest';
    const unsub = subscribeCustomerOrders(
      uid,
      (data) => {
        setOrders(data);
        const deliveredOrders = data.filter((o) => o.status === 'delivered');
        if (deliveredOrders.length > 0) {
          Promise.all(
            deliveredOrders.map(async (ord) => [ord.id, await getReviewByOrderId(ord.id)] as const)
          )
            .then((entries) => {
              const map: Record<string, OrderReview> = {};
              entries.forEach(([id, rev]) => {
                if (rev) map[id] = rev;
              });
              setReviewsByOrderId((prev) => ({ ...prev, ...map }));
            })
            .catch(() => {});
        }
      },
      userProfile?.phoneNumber
    );
    return () => unsub?.();
  }, [userProfile?.uid, userProfile?.phoneNumber]);

  const favoriteStores = stores.filter((s) =>
    userProfile?.favoriteStoreIds?.includes(s.id)
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileDetails({
      displayName: editName,
      phoneNumber: editPhone,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStreet.trim()) return;
    await addAddress({
      title: newTitle,
      city: newCity,
      district: newDistrict,
      street: newStreet.trim(),
      building: newBuilding.trim(),
      phone: newPhone.trim(),
      isDefault: (userProfile?.addresses?.length || 0) === 0,
    });
    setShowAddAddressModal(false);
    setNewStreet('');
    setNewBuilding('');
  };

  const getStatusBadge = (status: Order['status'], isRecentlyUpdated = false) => {
    const meta = ORDER_STATUS_VISUAL_META[status] || ORDER_STATUS_VISUAL_META.new;
    const StatusIcon = meta.icon;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all duration-300 ${meta.badgeBg} ${
          isRecentlyUpdated ? 'ring-4 ring-warning/20 scale-105' : ''
        }`}
      >
        <StatusIcon className={`w-3.5 h-3.5 ${meta.animationClass}`} />
        <span>{meta.shortLabel}</span>
      </span>
    );
  };

  const roleBadgeLabel = isAdmin ? 'مشرف المنصة' : 'عميل معتمد';

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Profile Header Card */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-brand-deep rounded-[14px] p-6 sm:p-8 text-white  shadow-emerald-950/10 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4 text-center sm:text-start">
          <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-[14px] bg-white/10 backdrop-blur-md border border-white/20 text-white flex items-center justify-center font-bold text-2xl shadow-inner">
            {userProfile?.displayName ? userProfile.displayName.charAt(0) : 'U'}
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold">{userProfile?.displayName || 'عميل اوردارك'}</h2>
              <span className="text-[13px] bg-warning-light text-warning px-2.5 py-0.5 rounded-full font-bold">
                {roleBadgeLabel}
              </span>
            </div>
            <p className="text-xs text-paper">{userProfile?.email || 'حساب مفعل'}</p>
            {userProfile?.phoneNumber && (
              <p className="text-xs text-paper/80 font-mono" dir="ltr">{userProfile.phoneNumber}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            onClick={onOpenAuth}
            className="px-4 py-2 bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-bold rounded-[8px] border border-white/20 transition-colors"
          >
            تبديل الحساب
          </button>
          <button
            onClick={logout}
            className="p-2 text-rose-200 hover:text-white hover:bg-hibiscus/20 rounded-[8px] transition-colors"
            title="تسجيل خروج"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-sand overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setActiveTab('orders')}
          className={`px-4 py-2.5 rounded-[8px] text-xs font-bold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'orders'
              ? 'bg-ink text-white'
              : 'text-ink-muted hover:text-ink hover:bg-paper'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>سجل الطلبات ({orders.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('favorites')}
          className={`px-4 py-2.5 rounded-[8px] text-xs font-bold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'favorites'
              ? 'bg-ink text-white'
              : 'text-ink-muted hover:text-ink hover:bg-paper'
          }`}
        >
          <Heart className="w-4 h-4 text-hibiscus" />
          <span>المتاجر المفضلة ({favoriteStores.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('addresses')}
          className={`px-4 py-2.5 rounded-[8px] text-xs font-bold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'addresses'
              ? 'bg-ink text-white'
              : 'text-ink-muted hover:text-ink hover:bg-paper'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>عناوين التوصيل ({userProfile?.addresses?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('account')}
          className={`px-4 py-2.5 rounded-[8px] text-xs font-bold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'account'
              ? 'bg-ink text-white'
              : 'text-ink-muted hover:text-ink hover:bg-paper'
          }`}
        >
          <User className="w-4 h-4" />
          <span>بيانات الحساب</span>
        </button>
      </div>

      {/* Tab 1: Orders History */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-[14px] border border-sand p-8 space-y-3">
              <ShoppingBag className="w-12 h-12 text-ink-muted mx-auto" />
              <h3 className="text-base font-bold text-ink">لا توجد طلبات سابقة حتى الآن</h3>
              <p className="text-xs text-ink-muted max-w-sm mx-auto">
                اطلب وجبتك المفضلة الآن وتابع حالتها مباشرة خطوة بخطوة!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => {
                const isUpdatedNow = justUpdatedOrderId === ord.id;
                const statusMeta =
                  ORDER_STATUS_VISUAL_META[ord.status] || ORDER_STATUS_VISUAL_META.new;
                const StatusIcon = statusMeta.icon;

                return (
                  <div
                    key={ord.id}
                    className={`bg-white rounded-[14px] p-5 border-2 transition-all duration-500 space-y-4 ${
                      isUpdatedNow
                        ? 'border-sand ring-4 ring-warning/20 bg-warning-light '
                        : 'border-sand  hover:border-brand'
                    }`}
                  >
                    {isUpdatedNow && (
                      <div className="px-3 py-1.5 rounded-[8px] bg-warning-light border border-sand text-warning text-xs font-bold flex items-center gap-2 animate-pulse">
                        <BellRing className="w-4 h-4 text-warning animate-bounce" />
                        <span>تم تحديث حالة هذا الطلب للتو: {statusMeta.label}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sand pb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-[14px] ${statusMeta.iconBg} ${statusMeta.iconColor} flex items-center justify-center font-bold shadow-2xs shrink-0`}
                        >
                          <StatusIcon className={`w-5 h-5 ${statusMeta.animationClass}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-ink">{ord.storeName}</h4>
                            {ord.isMultiStore && (
                              <span className="text-[13px] font-bold bg-brand-light text-brand px-2 py-0.5 rounded-md border border-brand">
                                طلب مجمّع 🛵
                              </span>
                            )}
                          </div>
                          <div className="text-[13px] text-ink-muted flex items-center flex-wrap gap-2">
                            <span className="font-mono text-brand font-bold">{ord.orderNumber}</span>
                            <span>•</span>
                            <span>{new Date(ord.createdAt).toLocaleDateString('ar-SA')}</span>
                            {ord.status !== 'rejected' && ord.status !== 'cancelled' && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold text-[13px] border ${
                                  isOrderPrepaid(ord)
                                    ? 'bg-warning-light text-warning border-sand'
                                    : 'bg-paper text-ink border-sand'
                                }`}
                              >
                                <KeyRound className="w-3 h-3 text-warning" />
                                <span>كود الاستلام:</span>
                                <span className="font-mono font-bold tracking-wider" dir="ltr">
                                  {getOrderDeliveryPin(ord)}
                                </span>
                                {isOrderPrepaid(ord) && <Lock className="w-2.5 h-2.5 text-warning" />}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:items-end gap-1">
                        <div className="flex items-center gap-2">
                          {getStatusBadge(ord.status, isUpdatedNow)}
                          <span className="text-sm font-bold text-ink">{ord.total} ج.م</span>
                        </div>
                        <span className="text-[12px] text-ink-muted">
                          {ord.deliveryFeeSetByAdmin
                            ? `التوصيل: ${ord.deliveryFee} ج.م`
                            : 'التوصيل يُحدد بعد التأكيد'}
                        </span>
                      </div>
                    </div>

                    {/* Live Progress Bar for Active Orders */}
                    {statusMeta.stepPercent > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-bold text-ink-muted">{statusMeta.description}</span>
                          <span className="font-bold text-brand">{statusMeta.stepPercent}%</span>
                        </div>
                        <div className="w-full h-2 bg-paper rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-l from-brand-deep to-brand-deep transition-all duration-700 rounded-full"
                            style={{ width: `${statusMeta.stepPercent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Items brief */}
                    <div className="text-xs text-ink-muted space-y-1">
                      {ord.items.map((i, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            <span className="font-bold text-brand me-1">{i.quantity}×</span>
                            {i.productName}
                            {ord.isMultiStore && i.storeName && (
                              <span className="text-[13px] text-ink-muted ms-1.5">({i.storeName})</span>
                            )}
                          </span>
                          <span className="text-ink-muted">{i.totalPrice} ج.م</span>
                        </div>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="pt-2 border-t border-sand flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => onTrackOrder(ord)}
                          className="px-4 py-2 bg-brand hover:bg-brand text-white text-xs font-bold rounded-[8px] transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>متابعة حالة الطلب</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        {ord.status === 'delivered' && (() => {
                          const existingReview = reviewsByOrderId[ord.id];
                          return existingReview ? (
                            <span className="inline-flex items-center gap-1 px-3 py-2 rounded-[8px] bg-warning-light text-ink text-xs font-bold border border-warning/30">
                              <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                              <span>تم التقييم ({existingReview.rating}/5)</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReviewingOrder(ord)}
                              className="px-3.5 py-2 bg-warning-light hover:bg-warning/20 text-ink text-xs font-bold rounded-[8px] border border-warning/40 transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                              <span>تقييم الطلب</span>
                            </button>
                          );
                        })()}
                      </div>

                      <button
                        onClick={() => onReorder(ord)}
                        className="px-4 py-2 text-brand hover:bg-brand-light text-xs font-bold rounded-[8px] border border-brand transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إعادة الطلب</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Favorite Stores */}
      {activeTab === 'favorites' && (
        <div className="space-y-4">
          {favoriteStores.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-[14px] border border-sand p-8 space-y-3">
              <Heart className="w-12 h-12 text-ink-muted mx-auto" />
              <h3 className="text-base font-bold text-ink">قائمة المفضلة فارغة</h3>
              <p className="text-xs text-ink-muted max-w-sm mx-auto">
                يمكنك الضغط على أيقونة القلب في بطاقة أي متجر لحفظه هنا والوصول إليه بسرعة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteStores.map((store) => (
                <StoreCard
                  key={store.id}
                  store={store}
                  onClick={() => onSelectStore(store)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Saved Addresses */}
      {activeTab === 'addresses' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">عناويني المسجلة للتوصيل</h3>
            <button
              onClick={() => setShowAddAddressModal(true)}
              className="px-3.5 py-1.5 bg-brand hover:bg-brand text-white text-xs font-bold rounded-[8px] flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عنوان جديد</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {userProfile?.addresses?.map((addr) => (
              <div
                key={addr.id}
                className="bg-white rounded-[14px] p-5 border border-sand  flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-[8px] bg-brand-light text-brand flex items-center justify-center font-bold">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-ink">{addr.title}</h4>
                      {addr.isDefault && (
                        <span className="text-[13px] text-brand font-bold bg-brand-light px-2 py-0.5 rounded-md">
                          العنوان الافتراضي
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => deleteAddress(addr.id)}
                    className="p-1.5 text-ink-muted hover:text-hibiscus hover:bg-hibiscus-light rounded-lg transition-colors"
                    title="حذف العنوان"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-ink-muted space-y-1">
                  <div>{addr.city}، {addr.district}</div>
                  <div className="text-ink-muted">{addr.street} {addr.building && `• ${addr.building}`}</div>
                  {addr.phone && <div className="font-mono text-ink-muted" dir="ltr">{addr.phone}</div>}
                </div>
              </div>
            ))}
          </div>

          {/* Add Address Modal */}
          {showAddAddressModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
              <div className="bg-white rounded-[14px] p-6 max-w-md w-full border border-sand  space-y-4">
                <div className="flex items-center justify-between border-b border-sand pb-3">
                  <h4 className="text-sm font-bold text-ink">إضافة عنوان جديد</h4>
                  <button
                    onClick={() => setShowAddAddressModal(false)}
                    className="text-ink-muted hover:text-ink-muted text-xs font-bold"
                  >
                    إلغاء
                  </button>
                </div>

                <form onSubmit={handleCreateAddress} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-ink block mb-1">اسم العنوان (مثل: المنزل، العمل)</label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-bold text-ink block mb-1">المدينة</label>
                      <input
                        type="text"
                        value={newCity}
                        onChange={(e) => setNewCity(e.target.value)}
                        onFocus={handleInputFocus}
                        required
                        className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-ink block mb-1">الحي</label>
                      <input
                        type="text"
                        value={newDistrict}
                        onChange={(e) => setNewDistrict(e.target.value)}
                        onFocus={handleInputFocus}
                        required
                        className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-ink block mb-1">الشارع</label>
                    <input
                      type="text"
                      value={newStreet}
                      onChange={(e) => setNewStreet(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      placeholder="اسم الشارع"
                      className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-ink block mb-1">المبنى والشقة</label>
                    <input
                      type="text"
                      value={newBuilding}
                      onChange={(e) => setNewBuilding(e.target.value)}
                      onFocus={handleInputFocus}
                      placeholder="مبنى 5، الدور 3"
                      className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-ink block mb-1">رقم الهاتف للتواصل</label>
                    <input
                      type="tel"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      dir="ltr"
                      className="w-full p-2.5 bg-paper border border-sand rounded-[8px] text-[16px] text-start scroll-mb-24"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-brand hover:bg-brand text-white font-bold rounded-[8px] text-xs transition-colors"
                  >
                    حفظ العنوان
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Account Info Edit */}
      {activeTab === 'account' && (
        <div className="bg-white rounded-[14px] p-6 border border-sand  max-w-lg space-y-4">
          <h3 className="text-sm font-bold text-ink border-b border-sand pb-3">
            تحديث البيانات الشخصية
          </h3>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-ink block mb-1">الاسم الكامل</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onFocus={handleInputFocus}
                className="w-full p-3 bg-paper border border-sand rounded-[8px] text-[16px] scroll-mb-24"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1">رقم الهاتف</label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                onFocus={handleInputFocus}
                dir="ltr"
                className="w-full p-3 bg-paper border border-sand rounded-[8px] text-[16px] text-start scroll-mb-24"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-ink hover:bg-black text-white text-xs font-bold rounded-[8px] transition-colors"
            >
              حفظ التعديلات
            </button>

            {savedSuccess && (
              <div className="p-2.5 bg-brand-light text-brand text-xs rounded-[8px] text-center font-bold flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand" />
                تم تحديث بياناتك بنجاح
              </div>
            )}
          </form>
        </div>
      )}

      <OrderReviewModal
        order={reviewingOrder}
        onClose={() => setReviewingOrder(null)}
        onSubmitted={(saved) => {
          setReviewsByOrderId((prev) => ({ ...prev, [saved.orderId]: saved }));
          setReviewingOrder(null);
        }}
      />
    </div>
  );
};
