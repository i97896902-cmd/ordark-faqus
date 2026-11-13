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

interface AdminDashboardPageProps {
  stores: StoreType[];
  onRefreshStores: () => void;
  onOpenCourierPortal?: (courierId: string) => void;
  initialExpandedOrderId?: string | null;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

const VALID_TABS: AdminTabId[] = [
  'orders',
  'reports',
  'catalog',
  'couriers',
  'offers',
  'settings',
];

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  stores,
  onRefreshStores,
  onOpenCourierPortal,
  initialExpandedOrderId,
  onTrackOrderAsCustomer,
}) => {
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

  const handleOpenStoreReport = useCallback((storeId: string) => {
    setSelectedReportStoreId(storeId);
    handleSelectTab('reports');
  }, [handleSelectTab]);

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
    <div className="min-h-screen bg-[#F5F7F6] pb-24 lg:pb-12">
      {/* Toast Notification */}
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
              className="w-7 h-7 rounded-[8px] flex items-center justify-center text-white/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Clean Unified Top Header + Navigation Bar */}
      <header className="bg-white border-b border-[#E5EAE7] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4">
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-[19px] font-bold text-ink">
                لوحة الإدارة — أوردرك فاقوس
              </h1>
              <p className="text-[13px] text-ink-muted">
                متابعة الطلبات، مبيعات المطاعم، وتحصيلات المناديب
              </p>
            </div>

            {/* Clean Desktop Horizontal Tabs */}
            <nav
              aria-label="أقسام الإدارة"
              className="hidden lg:flex items-center gap-1 bg-[#F5F7F6] p-1 rounded-[10px] border border-[#E5EAE7]"
            >
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectTab(tab.id)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-[8px] text-[13px] font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-brand text-white shadow-xs'
                        : 'text-ink-secondary hover:text-ink hover:bg-white/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && tab.count > 0 && (
                      <span
                        className={`text-[12px] font-mono px-1.5 py-0.2 rounded-md ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-brand/10 text-brand'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 pt-5">
        <Suspense
          fallback={
            <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-12 text-center text-[14px] text-ink-muted flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-brand" />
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="شريط التنقل السفلي"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E5EAE7] px-2 py-1"
      >
        <div className="grid grid-cols-6 gap-1">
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
                    ? 'text-brand font-bold bg-[#EDF7F2]'
                    : 'text-ink-muted hover:text-ink font-medium'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.shortLabel}
                </span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center">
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
