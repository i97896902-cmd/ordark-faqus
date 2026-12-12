import React, { useState, useEffect } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AuthProvider } from './context/AuthContext';
import { DiscountProvider } from './context/DiscountContext';
import { CartProvider } from './context/CartContext';
import { LocationProvider } from './context/LocationContext';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { CartDrawer } from './components/CartDrawer';
import { LocationModal } from './components/LocationModal';
import { ConflictModal } from './components/ConflictModal';
import { AuthModal } from './components/AuthModal';
import { OrderakLogo } from './components/OrderakLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { GlobalOrderToastContainer } from './components/CustomerOrderNotificationCenter';
import { AppRoutesView } from './components/AppRoutesView';
import { useAppController } from './hooks/useAppController';
import { COMPLAINTS_CONTACT } from '../shared';

const MainApp: React.FC = () => {
  const ctrl = useAppController();

  return (
    <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden bg-paper flex flex-col font-sans text-ink antialiased selection:bg-brand-light selection:text-brand pb-20 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-[8px] focus:bg-brand focus:text-white focus:text-[15px] focus:font-bold"
      >
        تخطي إلى المحتوى الرئيسي
      </a>

      <Navbar
        searchQuery={ctrl.searchQuery}
        onSearchChange={ctrl.setSearchQuery}
        onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
        currentPage={ctrl.currentPage}
        onNavigate={(p) => {
          ctrl.setCurrentPage(p);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        activeOrders={ctrl.customerOrders}
        orderNotifications={ctrl.orderNotifications}
        unreadNotificationsCount={ctrl.unreadNotificationsCount}
        justUpdatedOrderId={ctrl.justUpdatedOrderId}
        soundEnabled={ctrl.soundEnabled}
        onToggleSound={() => ctrl.setSoundEnabled((prev) => !prev)}
        onTrackOrder={ctrl.handleTrackOrderFromNotification}
        onMarkAllNotificationsRead={ctrl.handleMarkAllNotificationsRead}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-6 pt-5 pb-8 outline-none"
      >
        <AppRoutesView ctrl={ctrl} />
      </main>

      <GlobalOrderToastContainer
        toasts={ctrl.activeToasts}
        onDismissToast={(id) =>
          ctrl.setActiveToasts((prev) => prev.filter((t) => t.id !== id))
        }
        onTrackOrder={ctrl.handleTrackOrderFromNotification}
      />

      <CartDrawer onProceedToCheckout={ctrl.handleProceedToCheckout} />
      <LocationModal />
      <ConflictModal />
      <AuthModal
        isOpen={ctrl.isAuthModalOpen}
        onClose={() => ctrl.setIsAuthModalOpen(false)}
        onNavigate={(p) => {
          ctrl.setCurrentPage(p);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
      <OfflineIndicator />

      <BottomNav
        currentPage={ctrl.currentPage}
        onOpenAuth={() => ctrl.setIsAuthModalOpen(true)}
        onNavigate={(pageId) => {
          if (pageId === 'cart') {
            ctrl.setIsCartDrawerOpen(true);
          } else {
            ctrl.setCurrentPage(pageId);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
      />

      <footer className="mt-auto border-t border-sand bg-surface py-6 sm:py-8 px-4 sm:px-6 lg:px-8 text-center text-[13px] text-ink-muted space-y-2.5">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <OrderakLogo size="sm" />
          <span className="text-ink-muted hidden sm:inline">|</span>
          <span className="text-brand font-bold text-[13px]">
            منصة التوصيل المتكاملة في فاقوس - محافظة الشرقية 🇪🇬
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 text-[13px] text-ink">
          <span className="font-bold">
            رقم الشكاوى ({COMPLAINTS_CONTACT.fullName}):
          </span>
          <a
            href={COMPLAINTS_CONTACT.telHref}
            dir="ltr"
            className="font-mono font-bold text-brand hover:underline"
          >
            {COMPLAINTS_CONTACT.phone}
          </a>
          <span className="text-sand">•</span>
          <a
            href={COMPLAINTS_CONTACT.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-brand hover:underline"
          >
            واتساب الشكاوى
          </a>
        </div>
        <div className="text-[13px] text-ink-muted font-medium pt-1 space-y-1">
          <p>
            جميع الحقوق محفوظة © {new Date().getFullYear()} لشركة{' '}
            <span className="font-bold text-ink">lumere</span>
          </p>
          <p className="text-[12px] text-ink-muted">
            من صناعة وتطوير شركة{' '}
            <span className="font-bold text-brand">Nex Aura</span>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
      language="ar"
      region="EG"
    >
      {quotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-warning-light text-ink border-b border-warning px-4 py-2.5 text-[13px] flex items-center justify-between gap-3"
        >
          <span>
            <strong>Shared Maps demo key quota exhausted.</strong> Create a Google Cloud project
            and replace the key with your own to keep using this app — see{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-deep underline font-semibold"
            >
              Quota Exceeded Errors
            </a>{' '}
            for step-by-step instructions.
          </span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            aria-label="إغلاق التنبيه"
            className="p-1 text-ink hover:text-danger text-[17px] font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}
      <AuthProvider>
        <DiscountProvider>
          <CartProvider>
            <LocationProvider>
              <MainApp />
            </LocationProvider>
          </CartProvider>
        </DiscountProvider>
      </AuthProvider>
    </APIProvider>
  );
}
