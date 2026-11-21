import React, { Suspense, lazy } from 'react';
import { Lock } from 'lucide-react';
import { OrderakLogo } from './OrderakLogo';
import { ErrorBoundary } from './ErrorBoundary';
import { NotFoundPage } from './NotFoundPage';
import { HomePage } from '../pages/HomePage';
import { useAppController } from '../hooks/useAppController';

// Lazy-load secondary & heavy routes so initial bundle stays small (Phase 8.5.1)
const StoreDetailPage = lazy(() =>
  import('../pages/StoreDetailPage').then((m) => ({ default: m.StoreDetailPage }))
);
const CheckoutPage = lazy(() =>
  import('../pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderTrackingPage = lazy(() =>
  import('../pages/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage }))
);
const UserProfilePage = lazy(() =>
  import('../pages/UserProfilePage').then((m) => ({ default: m.UserProfilePage }))
);
const CustomOrderPage = lazy(() =>
  import('../pages/CustomOrderPage').then((m) => ({ default: m.CustomOrderPage }))
);
const AdminDashboardPage = lazy(() =>
  import('../pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const OffersPage = lazy(() =>
  import('../pages/OffersPage').then((m) => ({ default: m.OffersPage }))
);
const HelpSupportPage = lazy(() =>
  import('../pages/HelpSupportPage').then((m) => ({ default: m.HelpSupportPage }))
);
const JoinPartnerPage = lazy(() =>
  import('../pages/JoinPartnerPage').then((m) => ({ default: m.JoinPartnerPage }))
);
const CourierPortalPage = lazy(() =>
  import('../pages/CourierPortalPage').then((m) => ({ default: m.CourierPortalPage }))
);
const AboutPage = lazy(() =>
  import('../pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const CategoriesPage = lazy(() =>
  import('../pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);

import { KNOWN_PAGES } from '../utils/navigation';

interface AppRoutesViewProps {
  ctrl: ReturnType<typeof useAppController>;
}

export const AppRoutesView: React.FC<AppRoutesViewProps> = ({ ctrl }) => {
  return (
    <ErrorBoundary key={ctrl.currentPage}>
      <Suspense
        fallback={
          <div className="py-16 text-center space-y-3" role="status" aria-live="polite">
            <div className="flex justify-center animate-pulse">
              <OrderakLogo size="lg" />
            </div>
            <p className="text-[13px] font-bold text-ink-soft">جارٍ فتح الصفحة...</p>
          </div>
        }
      >
        {ctrl.currentPage === 'home' && (
          <HomePage
            stores={ctrl.stores}
            offers={ctrl.offers}
            loading={ctrl.catalogLoading}
            searchQuery={ctrl.searchQuery}
            onSearchChange={ctrl.setSearchQuery}
            onSelectStore={ctrl.handleSelectStore}
            onRetry={ctrl.fetchAppCatalog}
            onNavigate={(p) => {
              ctrl.setCurrentPage(p);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {ctrl.currentPage === 'categories' && (
          <CategoriesPage
            stores={ctrl.stores}
            loading={ctrl.catalogLoading}
            onSelectStore={ctrl.handleSelectStore}
            onBackToHome={() => {
              ctrl.setCurrentPage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {ctrl.currentPage === 'about' && (
          <AboutPage
            onBackToHome={() => ctrl.setCurrentPage('home')}
            onNavigate={(p) => {
              ctrl.setCurrentPage(p);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {ctrl.currentPage === 'store_detail' &&
          (ctrl.selectedStore ? (
            <StoreDetailPage
              store={ctrl.selectedStore}
              onBack={() => ctrl.navigateTo('home')}
            />
          ) : ctrl.storeRouteLoading ? (
            <div className="py-16 text-center space-y-3" role="status" aria-live="polite">
              <div className="flex justify-center animate-pulse">
                <OrderakLogo size="lg" />
              </div>
              <p className="text-[13px] font-bold text-ink-soft">جارٍ تحميل بيانات المتجر...</p>
            </div>
          ) : (
            <NotFoundPage onBackToHome={() => ctrl.navigateTo('home')} />
          ))}

        {ctrl.currentPage === 'checkout' && (
          <CheckoutPage
            onBack={() =>
              ctrl.selectedStore
                ? ctrl.navigateTo('store_detail', {
                    store: ctrl.selectedStore,
                    storeId: ctrl.selectedStore.id,
                  })
                : ctrl.navigateTo('home')
            }
            onOrderSuccess={ctrl.handleOrderSuccess}
            onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
          />
        )}

        {ctrl.currentPage === 'order_tracking' &&
          (ctrl.activeTrackingOrder ? (
            <OrderTrackingPage
              initialOrder={ctrl.activeTrackingOrder}
              onBackToHome={() => ctrl.navigateTo('home')}
              onReorder={ctrl.handleReorder}
              onSwitchToAdminForOrder={
                ctrl.isAdmin
                  ? (ord) => {
                      ctrl.setAdminFocusedOrderId(ord.id);
                      ctrl.navigateTo('admin_dashboard');
                    }
                  : undefined
              }
            />
          ) : ctrl.orderRouteLoading ? (
            <div className="py-16 text-center space-y-3" role="status" aria-live="polite">
              <div className="flex justify-center animate-pulse">
                <OrderakLogo size="lg" />
              </div>
              <p className="text-[13px] font-bold text-ink-soft">جارٍ تحميل بيانات الطلب...</p>
            </div>
          ) : (
            <NotFoundPage onBackToHome={() => ctrl.navigateTo('home')} />
          ))}

        {(ctrl.currentPage === 'profile' ||
          ctrl.currentPage === 'favorites' ||
          ctrl.currentPage === 'orders') && (
          <UserProfilePage
            stores={ctrl.stores}
            initialTab={ctrl.currentPage === 'favorites' ? 'favorites' : 'orders'}
            justUpdatedOrderId={ctrl.justUpdatedOrderId}
            onSelectStore={ctrl.handleSelectStore}
            onTrackOrder={(ord) => {
              ctrl.navigateTo('order_tracking', { order: ord, orderId: ord.id });
            }}
            onReorder={ctrl.handleReorder}
            onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
            onOpenCourierPortal={() => {
              ctrl.navigateTo('courier_portal');
            }}
          />
        )}

        {ctrl.currentPage === 'admin_dashboard' &&
          (ctrl.isAdmin ? (
            <AdminDashboardPage
              stores={ctrl.stores}
              onRefreshStores={ctrl.fetchAppCatalog}
              initialExpandedOrderId={ctrl.adminFocusedOrderId}
              onTrackOrderAsCustomer={(ord) => {
                ctrl.navigateTo('order_tracking', { order: ord, orderId: ord.id });
              }}
              onOpenCourierPortal={(courierId) => {
                ctrl.navigateTo('courier_portal', { courierId });
              }}
            />
          ) : (
            <div className="max-w-lg mx-auto my-12 bg-surface rounded-[14px] p-6 sm:p-8 border border-sand text-center space-y-4">
              <div className="w-16 h-16 rounded-[14px] bg-warning-light text-warning flex items-center justify-center mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h2 className="text-[20px] font-bold text-ink">
                هذه الصفحة مخصصة لإدارة المنصة فقط
              </h2>
              <p className="text-[15px] text-ink-muted">
                يرجى تسجيل الدخول بحساب المسؤول المعتمد (الذي يملك صلاحية Admin Claim) للوصول إلى لوحة تحكم الإدارة.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => ctrl.setIsAuthModalOpen(true)}
                  className="w-full sm:w-auto min-h-11 px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>تسجيل الدخول بحساب الإدارة</span>
                </button>
                <button
                  type="button"
                  onClick={() => ctrl.setCurrentPage('home')}
                  className="w-full sm:w-auto min-h-11 px-5 py-2.5 rounded-[8px] bg-paper hover:bg-sand/40 text-ink border border-sand text-[15px] font-bold transition-colors cursor-pointer"
                >
                  العودة للرئيسية
                </button>
              </div>
            </div>
          ))}

        {ctrl.currentPage === 'courier_portal' && (
          <CourierPortalPage
            initialCourierId={ctrl.selectedCourierId}
            onBackToHome={() => ctrl.setCurrentPage('home')}
            onNavigateToAdmin={() => {
              ctrl.setCurrentPage('admin_dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
          />
        )}

        {ctrl.currentPage === 'custom_order' && (
          <CustomOrderPage
            onBackToHome={() => ctrl.setCurrentPage('home')}
            onOrderSuccess={ctrl.handleOrderSuccess}
            onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
          />
        )}

        {ctrl.currentPage === 'offers' && (
          <OffersPage
            offers={ctrl.offers}
            stores={ctrl.stores}
            onSelectStore={ctrl.handleSelectStore}
            onNavigateToCategory={() => {
              ctrl.setCurrentPage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {ctrl.currentPage === 'support' && <HelpSupportPage />}

        {ctrl.currentPage === 'join_partner' && <JoinPartnerPage />}

        {!KNOWN_PAGES.has(ctrl.currentPage) && (
          <NotFoundPage onBackToHome={() => ctrl.setCurrentPage('home')} />
        )}
      </Suspense>
    </ErrorBoundary>
  );
};
