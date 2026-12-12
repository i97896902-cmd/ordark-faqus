import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import {
  ShoppingBag,
  Store,
  Tag,
  BarChart3,
  Settings,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Truck,
  Users,
  Image as ImageIcon,
  Star,
  Percent,
} from 'lucide-react';
import { auth } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import { Store as StoreType, Order, Offer, PlatformSettings } from '../types';
import { getOffers } from '../services/offerService';
import {
  DEFAULT_HERO_SLIDES,
  fetchDatabaseStats,
  getPlatformSettings,
  subscribeAppAnalytics,
  DatabaseStats,
  AppAnalyticsStats,
} from '../services/adminService';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  AdminTabId,
  LAST_TAB_SESSION_KEY,
  getAdminActivityLog,
} from './admin/adminConstants';
import { useAdminOrders } from './admin/hooks/useAdminOrders';

const OrdersTab = lazy(() =>
  import('./admin/OrdersTab').then((m) => ({ default: m.OrdersTab }))
);
const CatalogTab = lazy(() =>
  import('./admin/CatalogTab').then((m) => ({ default: m.CatalogTab }))
);
const DiscountsTab = lazy(() =>
  import('./admin/DiscountsTab').then((m) => ({ default: m.DiscountsTab }))
);
const OffersTab = lazy(() =>
  import('./admin/OffersTab').then((m) => ({ default: m.OffersTab }))
);
const BannersTab = lazy(() =>
  import('./admin/BannersTab').then((m) => ({ default: m.BannersTab }))
);
const ReviewsTab = lazy(() =>
  import('./admin/ReviewsTab').then((m) => ({ default: m.ReviewsTab }))
);
const ReportsTab = lazy(() =>
  import('./admin/ReportsTab').then((m) => ({ default: m.ReportsTab }))
);
const SettingsTab = lazy(() =>
  import('./admin/SettingsTab').then((m) => ({ default: m.SettingsTab }))
);
const CustomersTab = lazy(() =>
  import('./admin/CustomersTab').then((m) => ({ default: m.CustomersTab }))
);

interface AdminDashboardPageProps {
  stores: StoreType[];
  onRefreshStores: () => void;
  initialExpandedOrderId?: string | null;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

const VALID_TABS: AdminTabId[] = [
  'orders',
  'customers',
  'reports',
  'catalog',
  'discounts',
  'offers',
  'banners',
  'reviews',
  'settings',
];

const TAB_SUBTITLES: Record<AdminTabId, string> = {
  orders: 'لوحة الطلبات',
  customers: 'دليل العملاء',
  reports: 'المبيعات والتقارير',
  catalog: 'إدارة المتاجر والمنيو',
  discounts: 'إدارة الخصومات',
  offers: 'العروض والكوبونات',
  banners: 'إدارة البانرات والصور',
  reviews: 'إدارة تقييمات العملاء',
  settings: 'إعدادات المنصة',
};

const ADMIN_NAV_ITEMS: {
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'orders', label: 'الطلبات', shortLabel: 'الطلبات', icon: ShoppingBag },
  { id: 'customers', label: 'العملاء', shortLabel: 'العملاء', icon: Users },
  { id: 'reports', label: 'المبيعات والتقارير', shortLabel: 'المبيعات', icon: BarChart3 },
  { id: 'catalog', label: 'المتاجر والمنيو', shortLabel: 'المتاجر', icon: Store },
  { id: 'discounts', label: 'إدارة الخصومات', shortLabel: 'الخصومات', icon: Percent },
  { id: 'offers', label: 'العروض', shortLabel: 'العروض', icon: Tag },
  { id: 'banners', label: 'البانرات', shortLabel: 'البانرات', icon: ImageIcon },
  { id: 'reviews', label: 'التقييمات', shortLabel: 'التقييمات', icon: Star },
  { id: 'settings', label: 'الإعدادات', shortLabel: 'الإعدادات', icon: Settings },
];

const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  vodafoneCashNumber: '01034034220',
  instaPayAccount: 'orderak.faqous@instapay',
  walletRecipientName: 'إدارة أوردرك فاقوس',
};

const INITIAL_APP_ANALYTICS: AppAnalyticsStats = {
  totalDownloads: 0,
  androidInstalls: 0,
  iosInstalls: 0,
  desktopInstalls: 0,
  standaloneLaunches: 0,
  totalVisits: 1,
  recentInstalls: [],
};

function formatHeaderClock(date: Date): { dateText: string; timeText: string } {
  const weekday = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(date);
  const day = date.getDate();
  const month = new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(date);
  const hours24 = date.getHours();
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return {
    dateText: `النهاردة، ${weekday} ${day} ${month}`,
    timeText: `${hours12}:${minutes} ${period}`,
  };
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  stores,
  onRefreshStores,
  initialExpandedOrderId,
  onTrackOrderAsCustomer,
}) => {
  const { currentUser, userProfile, sendVerificationEmail, refreshAuthStatus } = useAuth();
  const isOnline = useOnlineStatus();
  const [now, setNow] = useState<Date>(() => new Date());
  const [sendingVerifyEmail, setSendingVerifyEmail] = useState(false);
  const [checkingVerifyStatus, setCheckingVerifyStatus] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const clockDisplay = useMemo(() => formatHeaderClock(now), [now]);

  const [activeTab, setActiveTab] = useState<AdminTabId>(() => {
    if (initialExpandedOrderId) return 'orders';
    try {
      const saved = sessionStorage.getItem(LAST_TAB_SESSION_KEY) as AdminTabId | null;
      if (saved && VALID_TABS.includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'orders';
  });

  const handleSelectTab = useCallback((tab: AdminTabId) => {
    setActiveTab(tab);
    try {
      sessionStorage.setItem(LAST_TAB_SESSION_KEY, tab);
    } catch {
      // ignore storage errors
    }
  }, []);

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleNotify = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      setToast({ message, type });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    []
  );

  const actorName = useMemo(() => {
    const user = auth.currentUser;
    return user?.displayName || user?.email || 'مشغّل المنصة';
  }, []);

  const [activityLog, setActivityLog] = useState(() => getAdminActivityLog());
  const refreshActivityLog = useCallback(() => {
    setActivityLog(getAdminActivityLog());
  }, []);

  const ordersHook = useAdminOrders({
    initialExpandedOrderId,
    actorName,
    onNotify: handleNotify,
    onActivityLogged: refreshActivityLog,
  });

  useEffect(() => {
    if (initialExpandedOrderId) {
      handleSelectTab('orders');
    }
  }, [initialExpandedOrderId, handleSelectTab]);

  const [offers, setOffers] = useState<Offer[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );
  const [dbStats, setDbStats] = useState<DatabaseStats | null>(null);
  const [appAnalytics, setAppAnalytics] = useState<AppAnalyticsStats>(INITIAL_APP_ANALYTICS);

  const refreshOffers = useCallback(() => {
    getOffers().then(setOffers).catch(() => {});
  }, []);

  const refreshAllAdminData = useCallback(() => {
    onRefreshStores();
    refreshOffers();
    fetchDatabaseStats().then(setDbStats).catch(() => {});
    getPlatformSettings().then(setPlatformSettings).catch(() => {});
  }, [onRefreshStores, refreshOffers]);

  useEffect(() => {
    refreshOffers();
    getPlatformSettings().then(setPlatformSettings).catch(() => {});
    const unsubAnalytics = subscribeAppAnalytics(setAppAnalytics);
    return () => unsubAnalytics();
  }, [refreshOffers]);

  useEffect(() => {
    if (activeTab === 'settings') {
      fetchDatabaseStats().then(setDbStats).catch(() => {});
    }
  }, [activeTab]);

  const [selectedReportStoreId, setSelectedReportStoreId] = useState<string | null>(null);

  const handleOpenStoreReport = useCallback(
    (storeId: string) => {
      setSelectedReportStoreId(storeId);
      handleSelectTab('reports');
    },
    [handleSelectTab]
  );

  const unhandledNewOrdersCount = ordersHook.queueCounts.new;

  return (
    <div className="min-h-screen bg-[#F3F5F4] pb-24 lg:pb-12">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md"
        >
          <div className="rounded-[12px] bg-ink text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[14px] font-bold">
              {toast.type === 'error' ? (
                <AlertCircle className="w-5 h-5 text-[#F87171] shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="إغلاق التنبيه"
              className="w-7 h-7 rounded-[8px] flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="max-w-[1060px] mx-auto px-3 sm:px-4 pt-3 sm:pt-4 space-y-4">
        <header className="bg-white rounded-[20px] border border-[#E6EBE8] shadow-[0_2px_12px_rgba(16,32,24,0.04)] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[#0B6B4C] text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[18px] sm:text-[19px] font-extrabold text-ink leading-tight truncate">
                  أوردرك فاقوس
                </h1>
                <p className="text-[13px] font-medium text-[#6C7C74] truncate">
                  {TAB_SUBTITLES[activeTab]}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-5 shrink-0">
              <div className="text-left leading-tight hidden sm:block">
                <div className="text-[12px] font-medium text-[#6C7C74]">
                  {clockDisplay.dateText}
                </div>
                <div className="text-[18px] font-extrabold text-[#0B6B4C] font-mono tabular-nums mt-0.5">
                  {clockDisplay.timeText}
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold shrink-0 ${
                  isOnline
                    ? 'bg-[#E8F5EF] text-[#0B6B4C]'
                    : 'bg-[#FDF0F1] text-[#C82333]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOnline ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                  }`}
                />
                <span>{isOnline ? 'شغّال' : 'غير متصل'}</span>
              </div>
            </div>
          </div>
        </header>

        {currentUser?.email && !currentUser.emailVerified && userProfile?.role !== 'admin' && (
          <div
            role="alert"
            className="bg-[#FFFBEB] border border-[#FCD34D] rounded-[16px] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-[13px] text-[#92400E]">
              <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  الحساب ({currentUser.email}) غير مُفعّل البريد الإلكتروني على السحابة
                </p>
                <p className="text-[12px] text-[#B45309] mt-0.5">
                  لتفعيل الحذف والتعديل والمزامنة الفورية مع باقي الأجهزة والحسابات، فعّل البريد الإلكتروني أو سجّل الدخول عبر Google.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={sendingVerifyEmail}
                onClick={async () => {
                  setSendingVerifyEmail(true);
                  try {
                    await sendVerificationEmail();
                    handleNotify('تم إرسال رابط تفعيل البريد إلى بريدك الإلكتروني', 'success');
                  } catch {
                    handleNotify('تعذر إرسال رابط التفعيل حالياً. حاول بعد قليل.', 'error');
                  } finally {
                    setSendingVerifyEmail(false);
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-[10px] bg-[#D97706] hover:bg-[#B45309] text-white text-[12px] font-bold cursor-pointer disabled:opacity-50"
              >
                {sendingVerifyEmail ? 'جاري الإرسال...' : 'إرسال رابط التفعيل'}
              </button>
              <button
                type="button"
                disabled={checkingVerifyStatus}
                onClick={async () => {
                  setCheckingVerifyStatus(true);
                  try {
                    const verified = await refreshAuthStatus();
                    if (verified) {
                      ordersHook.handleRefreshOrders();
                      handleNotify('تم تفعيل الحساب بنجاح ومزامنة الطلبات', 'success');
                    } else {
                      handleNotify('لم يتم تفعيل البريد بعد. افتح الرابط المرسل ثم أعد المحاولة.', 'error');
                    }
                  } finally {
                    setCheckingVerifyStatus(false);
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-[10px] bg-white border border-[#F59E0B] text-[#92400E] text-[12px] font-bold cursor-pointer disabled:opacity-50"
              >
                {checkingVerifyStatus ? 'جاري التحقق...' : 'تحديث الحالة'}
              </button>
            </div>
          </div>
        )}

        <nav
          aria-label="أقسام الإدارة"
          className="hidden lg:flex items-center gap-1.5 bg-white/80 p-1.5 rounded-[14px] border border-[#E6EBE8]"
        >
          {ADMIN_NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = tab.id === 'orders' ? unhandledNewOrdersCount : undefined;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-[10px] text-[13px] font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0B6B4C] text-white shadow-xs'
                    : 'text-[#4A5A52] hover:text-ink hover:bg-[#F3F5F4]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                {count !== undefined && count > 0 && (
                  <span
                    className={`text-[12px] font-mono tabular-nums px-1.5 rounded-md ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#E8F5EF] text-[#0B6B4C]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <main>
          <Suspense
            fallback={
              <div className="bg-white rounded-[18px] border border-[#E6EBE8] p-12 text-center text-[14px] text-[#6C7C74] flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#0B6B4C]" />
                <span>جاري التحميل...</span>
              </div>
            }
          >
            {activeTab === 'orders' && (
              <OrdersTab
                {...ordersHook}
                whatsappTemplate={platformSettings.whatsappConfirmationTemplate}
                onTrackOrderAsCustomer={onTrackOrderAsCustomer}
              />
            )}

            {activeTab === 'customers' && (
              <CustomersTab
                orders={ordersHook.orders}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
                onInspectOrder={(orderId) => {
                  ordersHook.setExpandedOrderId(orderId);
                  handleSelectTab('orders');
                }}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsTab
                orders={ordersHook.orders}
                stores={stores}
                appAnalytics={appAnalytics}
                onNotify={handleNotify}
                initialSelectedStoreId={selectedReportStoreId}
                onClearInitialStoreId={() => setSelectedReportStoreId(null)}
              />
            )}

            {activeTab === 'catalog' && (
              <CatalogTab
                stores={stores}
                onRefreshStores={onRefreshStores}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
                onOpenStoreReport={handleOpenStoreReport}
              />
            )}

            {activeTab === 'discounts' && (
              <DiscountsTab
                stores={stores}
                orders={ordersHook.orders}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
              />
            )}

            {activeTab === 'offers' && (
              <OffersTab
                offers={offers}
                orders={ordersHook.orders}
                onRefreshOffers={refreshOffers}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
              />
            )}

            {activeTab === 'banners' && (
              <BannersTab
                initialSlides={platformSettings.heroSlides || DEFAULT_HERO_SLIDES}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
                onSavedSlides={(nextSlides) =>
                  setPlatformSettings((prev) => ({ ...prev, heroSlides: nextSlides }))
                }
              />
            )}

            {activeTab === 'reviews' && (
              <ReviewsTab
                stores={stores}
                actorName={actorName}
                onNotify={handleNotify}
                onActivityLogged={refreshActivityLog}
                onRefreshStores={onRefreshStores}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                initialSettings={platformSettings}
                dbStats={dbStats}
                onRefreshData={refreshAllAdminData}
                activityLog={activityLog}
                onRefreshActivityLog={refreshActivityLog}
                actorName={actorName}
                onNotify={handleNotify}
              />
            )}
          </Suspense>
        </main>
      </div>

      <nav
        aria-label="شريط التنقل السفلي"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E6EBE8] px-1.5 py-1"
      >
        <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
          {ADMIN_NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = tab.id === 'orders' ? unhandledNewOrdersCount : undefined;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative min-h-[50px] min-w-[56px] flex-1 py-1.5 px-1.5 rounded-[8px] flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#0B6B4C] font-bold bg-[#E8F5EF]'
                    : 'text-[#6C7C74] hover:text-ink font-medium'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.shortLabel}
                </span>
                {count !== undefined && count > 0 && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#0B6B4C] text-white text-[10px] font-bold flex items-center justify-center">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
