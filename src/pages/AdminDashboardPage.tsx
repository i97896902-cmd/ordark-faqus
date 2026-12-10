import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import {
  ShoppingBag,
  Store,
  Bike,
  Tag,
  BarChart3,
  Settings,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Truck,
  Users,
} from 'lucide-react';
import { auth } from '../firebase/config';
import {
  Store as StoreType,
  Order,
  Offer,
  DeliveryCourier,
  PlatformSettings,
} from '../types';
import { getOffers } from '../services/offerService';
import {
  fetchDatabaseStats,
  getPlatformSettings,
  subscribeAppAnalytics,
  DatabaseStats,
  AppAnalyticsStats,
} from '../services/adminService';
import { subscribeCouriers } from '../services/courierService';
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
const CouriersTab = lazy(() =>
  import('./admin/CouriersTab').then((m) => ({ default: m.CouriersTab }))
);
const OffersTab = lazy(() =>
  import('./admin/OffersTab').then((m) => ({ default: m.OffersTab }))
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
  onOpenCourierPortal?: (courierId: string) => void;
  initialExpandedOrderId?: string | null;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

const VALID_TABS: AdminTabId[] = [
  'orders',
  'customers',
  'reports',
  'catalog',
  'couriers',
  'offers',
  'settings',
];

const TAB_SUBTITLES: Record<AdminTabId, string> = {
  orders: 'لوحة الطلبات',
  customers: 'دليل العملاء',
  reports: 'المبيعات والتقارير',
  catalog: 'إدارة المتاجر والمنيو',
  couriers: 'متابعة المناديب',
  offers: 'العروض والكوبونات',
  settings: 'إعدادات المنصة',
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
  onOpenCourierPortal,
  initialExpandedOrderId,
  onTrackOrderAsCustomer,
}) => {
  const isOnline = useOnlineStatus();
  const [now, setNow] = useState<Date>(() => new Date());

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
      // ignore
    }
    return 'orders';
  });

  const handleSelectTab = useCallback((tab: AdminTabId) => {
    setActiveTab(tab);
    try {
      sessionStorage.setItem(LAST_TAB_SESSION_KEY, tab);
    } catch {
      // ignore
    }
  }, []);

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  const handleNotify = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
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

  const [couriers, setCouriers] = useState<DeliveryCourier[]>([]);
  useEffect(() => {
    const unsub = subscribeCouriers((list) => {
      setCouriers(list);
    });
    return () => unsub();
  }, []);

  const [offers, setOffers] = useState<Offer[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    vodafoneCashNumber: '01034034220',
    instaPayAccount: 'orderak.faqous@instapay',
    walletRecipientName: 'إدارة أوردرك فاقوس',
  });
  const [dbStats, setDbStats] = useState<DatabaseStats | null>(null);
  const [appAnalytics, setAppAnalytics] = useState<AppAnalyticsStats>({
    totalDownloads: 0,
    androidInstalls: 0,
    iosInstalls: 0,
    desktopInstalls: 0,
    standaloneLaunches: 0,
    totalVisits: 1,
    recentInstalls: [],
  });

  const refreshOffers = useCallback(() => {
    getOffers().then(setOffers).catch(console.warn);
  }, []);

  const refreshAllAdminData = useCallback(() => {
    onRefreshStores();
    refreshOffers();
    fetchDatabaseStats().then(setDbStats).catch(console.warn);
    getPlatformSettings().then(setPlatformSettings).catch(console.warn);
  }, [onRefreshStores, refreshOffers]);

  useEffect(() => {
    refreshOffers();
    getPlatformSettings().then(setPlatformSettings).catch(console.warn);
    const unsubAnalytics = subscribeAppAnalytics(setAppAnalytics);
    return () => unsubAnalytics();
  }, [refreshOffers]);

  useEffect(() => {
    if (activeTab === 'settings') {
      fetchDatabaseStats().then(setDbStats).catch(console.warn);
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

  const navTabs: {
    id: AdminTabId;
    label: string;
    shortLabel: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
  }[] = [
    {
      id: 'orders',
      label: 'الطلبات',
      shortLabel: 'الطلبات',
      icon: ShoppingBag,
      count: unhandledNewOrdersCount,
    },
    {
      id: 'customers',
      label: 'العملاء',
      shortLabel: 'العملاء',
      icon: Users,
    },
    {
      id: 'reports',
      label: 'المبيعات والتقارير',
      shortLabel: 'المبيعات',
      icon: BarChart3,
    },
    {
      id: 'catalog',
      label: 'المتاجر والمنيو',
      shortLabel: 'المتاجر',
      icon: Store,
    },
    {
      id: 'couriers',
      label: 'المناديب',
      shortLabel: 'المناديب',
      icon: Bike,
    },
    {
      id: 'offers',
      label: 'العروض',
      shortLabel: 'العروض',
      icon: Tag,
    },
    {
      id: 'settings',
      label: 'الإعدادات',
      shortLabel: 'الإعدادات',
      icon: Settings,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F3F5F4] pb-24 lg:pb-12">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md"
        >
          <div className="rounded-[12px] bg-[#17231E] text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3">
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
        {/* Floating Header Card matching screenshot */}
        <header className="bg-white rounded-[20px] border border-[#E6EBE8] shadow-[0_2px_12px_rgba(16,32,24,0.04)] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="flex items-center justify-between gap-4">
            {/* Brand + Title (RTL start) */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[#0B6B4C] text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[18px] sm:text-[19px] font-extrabold text-[#17231E] leading-tight truncate">
                  أوردرك فاقوس
                </h1>
                <p className="text-[13px] font-medium text-[#6C7C74] truncate">
                  {TAB_SUBTITLES[activeTab]}
                </p>
              </div>
            </div>

            {/* Live Date / Time + Connection Status (RTL end) */}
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

        {/* Clean Desktop Section Tabs */}
        <nav
          aria-label="أقسام الإدارة"
          className="hidden lg:flex items-center gap-1.5 bg-white/80 p-1.5 rounded-[14px] border border-[#E6EBE8]"
        >
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-[10px] text-[13px] font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0B6B4C] text-white shadow-xs'
                    : 'text-[#4A5A52] hover:text-[#17231E] hover:bg-[#F3F5F4]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`text-[12px] font-mono tabular-nums px-1.5 rounded-md ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#E8F5EF] text-[#0B6B4C]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Content Area */}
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
                couriers={couriers}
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
                couriers={couriers}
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

            {activeTab === 'couriers' && (
              <CouriersTab
                couriers={couriers}
                orders={ordersHook.orders}
                onOpenCourierPortal={(courierId) =>
                  onOpenCourierPortal && onOpenCourierPortal(courierId)
                }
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="شريط التنقل السفلي"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E6EBE8] px-1.5 py-1"
      >
        <div className="grid grid-cols-7 gap-0.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative min-h-[50px] py-1.5 px-1 rounded-[8px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive
                    ? 'text-[#0B6B4C] font-bold bg-[#E8F5EF]'
                    : 'text-[#6C7C74] hover:text-[#17231E] font-medium'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.shortLabel}
                </span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#0B6B4C] text-white text-[10px] font-bold flex items-center justify-center">
                    {tab.count}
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

