import React, { useState } from 'react';
import {
  Home,
  LayoutGrid,
  Tag,
  Users,
  MapPin,
  Search,
  ShoppingCart,
  User,
  ChevronDown,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  Bike,
  Heart,
  ShoppingBag,
  HelpCircle,
  UserPlus,
  Coins,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLocation } from '../context/LocationContext';
import { OrderakLogo } from './OrderakLogo';
import {
  LiveOrderStatusNavbarWidget,
  OrderNotificationItem,
} from './CustomerOrderNotificationCenter';
import { Order } from '../types';
import { buildRouteUrl, isPlainLeftClick } from '../utils/navigation';

interface NavbarProps {
  onSearchChange?: (q: string) => void;
  searchQuery?: string;
  onOpenAuth: () => void;
  currentPage: string;
  onNavigate: (page: string) => void;
  activeOrders?: Order[];
  orderNotifications?: OrderNotificationItem[];
  unreadNotificationsCount?: number;
  justUpdatedOrderId?: string | null;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onTrackOrder?: (order: Order, notificationId?: string) => void;
  onMarkAllNotificationsRead?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onSearchChange,
  searchQuery = '',
  onOpenAuth,
  currentPage,
  onNavigate,
  activeOrders = [],
  orderNotifications = [],
  unreadNotificationsCount = 0,
  justUpdatedOrderId = null,
  soundEnabled = true,
  onToggleSound = () => {},
  onTrackOrder = () => {},
  onMarkAllNotificationsRead = () => {},
}) => {
  const { currentUser, userProfile, isAdmin, isCourier, isCourierLeader, matchedCourier, logout } =
    useAuth();
  const { totalItemsCount, setIsCartDrawerOpen } = useCart();
  const { selectedLocation, setIsLocationModalOpen } = useLocation();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenCategoriesPage = () => {
    onNavigate('categories');
    setMobileMenuOpen(false);
  };

  const handleSearchInput = (value: string) => {
    onSearchChange?.(value);
    if (value.trim() && currentPage !== 'home' && currentPage !== 'categories') {
      onNavigate('home');
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-paper border-b border-sand pt-safe">
      <nav
        aria-label="الشريط الرئيسي"
        className="max-w-[1200px] mx-auto px-4 lg:px-6"
      >
        {/* Main Row: 68px height on Desktop & Tablet */}
        <div className="flex items-center justify-between min-h-[64px] lg:h-[70px] gap-2 lg:gap-4">
          {/* Right / Start Side: Logo + Desktop Links */}
          <div className="flex items-center gap-3 xl:gap-5 shrink-0">
            <a
              href={buildRouteUrl({ page: 'home' })}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                onNavigate('home');
              }}
              aria-label="الصفحة الرئيسية — أوردرك فاقوس"
              className="flex items-center gap-2 text-start shrink-0 min-h-[44px] active:scale-[.98] transition-transform duration-120"
            >
              <OrderakLogo size="md" />
            </a>

            {/* Desktop Primary Links (>=1024px) */}
            <div className="hidden lg:flex items-center gap-1.5 xl:gap-2">
              {/* 1. الرئيسية */}
              <a
                href={buildRouteUrl({ page: 'home' })}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  onNavigate('home');
                }}
                aria-current={currentPage === 'home' ? 'page' : undefined}
                className={`min-h-[44px] px-4 py-2 rounded-full text-[14px] font-bold flex items-center gap-2 active:scale-[.98] transition-all duration-120 ${
                  currentPage === 'home'
                    ? 'bg-brand text-paper'
                    : 'text-ink hover:bg-tile'
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>الرئيسية</span>
              </a>

              {/* 2. الأقسام */}
              <button
                type="button"
                onClick={handleOpenCategoriesPage}
                aria-current={currentPage === 'categories' ? 'page' : undefined}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-[14px] font-bold flex items-center gap-1.5 active:scale-[.98] transition-all duration-120 cursor-pointer ${
                  currentPage === 'categories'
                    ? 'bg-brand text-paper'
                    : 'text-ink hover:bg-tile'
                }`}
              >
                <LayoutGrid
                  className={`w-4 h-4 shrink-0 ${
                    currentPage === 'categories' ? 'text-paper' : 'text-ink-soft'
                  }`}
                />
                <span>الأقسام</span>
              </button>

              {/* 3. العروض */}
              <a
                href={buildRouteUrl({ page: 'offers' })}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  onNavigate('offers');
                }}
                aria-current={currentPage === 'offers' ? 'page' : undefined}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-[14px] font-bold flex items-center gap-1.5 active:scale-[.98] transition-all duration-120 ${
                  currentPage === 'offers'
                    ? 'bg-brand text-paper'
                    : 'text-ink hover:bg-tile'
                }`}
              >
                <Tag className="w-4 h-4 shrink-0" />
                <span>العروض</span>
              </a>

              {/* 4. من نحن */}
              <a
                href={buildRouteUrl({ page: 'about' })}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  onNavigate('about');
                }}
                aria-current={currentPage === 'about' ? 'page' : undefined}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-[14px] font-bold flex items-center gap-1.5 active:scale-[.98] transition-all duration-120 ${
                  currentPage === 'about'
                    ? 'bg-brand text-paper'
                    : 'text-ink hover:bg-tile'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>من نحن</span>
              </a>
            </div>
          </div>

          {/* Center: Pill Search Bar (Tablet >=768px & Desktop >=1024px) */}
          <div className="hidden md:flex flex-1 max-w-[340px] xl:max-w-[380px]">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-ink-soft absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="ابحث عن مطعم، نوع أكلة، أو منتج"
                value={searchQuery}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="ابحث عن مطعم، نوع أكلة، أو منتج..."
                className="w-full ps-10 pe-9 min-h-[44px] bg-field rounded-full text-[16px] font-medium text-ink placeholder:text-ink-soft focus:bg-paper border border-transparent focus:border-brand focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchInput('')}
                  aria-label="مسح البحث"
                  className="absolute end-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-ink-soft hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Left / End Side: Cart with Badge + Account Dropdown + Tablet/Mobile Menu */}
          <div className="flex items-center gap-2 xl:gap-3 shrink-0">
            {/* Courier Portal quick entry button in top bar (visible to logged-in Courier / Courier Leader) */}
            {Boolean(currentUser && (isCourier || matchedCourier)) && (
              <button
                type="button"
                onClick={() => onNavigate('courier_portal')}
                aria-label="بوابة الكابتن"
                className={`flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-[13px] font-bold active:scale-[.98] transition-all duration-120 cursor-pointer ${
                  currentPage === 'courier_portal'
                    ? 'bg-brand-deep text-paper'
                    : 'bg-mint-soft text-brand hover:bg-mint'
                }`}
              >
                <Bike className="w-4 h-4 shrink-0" />
                <span>{isCourierLeader && !isAdmin ? 'بوابة قائد المناديب' : 'بوابة الكابتن'}</span>
              </button>
            )}

            {/* Admin quick entry button in top bar (visible to logged-in Admin only) */}
            {Boolean(currentUser && isAdmin) && (
              <button
                type="button"
                onClick={() => onNavigate('admin_dashboard')}
                aria-label="لوحة التحكم"
                className={`flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-[13px] font-bold active:scale-[.98] transition-all duration-120 cursor-pointer ${
                  currentPage === 'admin_dashboard'
                    ? 'bg-brand-deep text-paper'
                    : 'bg-mint-soft text-brand hover:bg-mint'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>لوحة التحكم</span>
              </button>
            )}

            <LiveOrderStatusNavbarWidget
              activeOrders={activeOrders}
              notifications={orderNotifications}
              unreadCount={unreadNotificationsCount}
              justUpdatedOrderId={justUpdatedOrderId}
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              onTrackOrder={onTrackOrder}
              onMarkAllRead={onMarkAllNotificationsRead}
              onViewAllOrders={() => onNavigate('orders')}
            />

            {/* Cart Icon with Red Badge (hidden on zero) + polite live region */}
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(true)}
                aria-label={`سلة المشتريات (${totalItemsCount} أصناف)`}
                className="relative min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-ink hover:bg-tile active:scale-[.98] transition-all duration-120 cursor-pointer"
              >
                <ShoppingCart className="w-5 h-5 stroke-[2]" />
                {totalItemsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 start-1 min-w-[20px] h-5 px-1 rounded-full bg-badge text-paper text-[13px] font-bold flex items-center justify-center leading-none"
                  >
                    {totalItemsCount}
                  </span>
                )}
              </button>
              <span className="sr-only" aria-live="polite" aria-atomic="true">
                {totalItemsCount > 0
                  ? `يوجد ${totalItemsCount} أصناف في السلة`
                  : 'السلة فارغة'}
              </span>
            </div>

            <span
              aria-hidden="true"
              className="hidden sm:block h-5 w-px bg-sand"
            />

            {/* Account Dropdown ("حسابي" for logged-in, "تسجيل الدخول" for guest) */}
            {userProfile ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((prev) => !prev)}
                  aria-label="قائمة حسابي"
                  aria-expanded={userDropdownOpen}
                  className="min-h-[44px] px-2.5 rounded-full hover:bg-tile text-ink text-[14px] font-bold flex items-center gap-1.5 active:scale-[.98] transition-all duration-120 cursor-pointer"
                >
                  <User className="w-4 h-4 text-ink shrink-0" />
                  <span>حسابي</span>
                  <ChevronDown className="w-3.5 h-3.5 text-ink-soft shrink-0" />
                </button>

                {userDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setUserDropdownOpen(false)}
                    />
                    <div
                      role="menu"
                      aria-label="خيارات الحساب"
                      className="absolute end-0 mt-2 w-60 bg-paper rounded-[16px] border border-sand py-2 z-40 shadow-sm"
                    >
                      <div className="px-4 py-2.5 border-b border-sand">
                        <div className="text-[15px] font-bold text-ink truncate">
                          {userProfile.displayName}
                        </div>
                        <div className="text-[13px] text-ink-soft truncate">
                          {userProfile.email || userProfile.phoneNumber}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onNavigate('orders');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-ink hover:bg-tile flex items-center gap-2.5 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 text-brand" />
                        <span>طلباتي</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onNavigate('favorites');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-ink hover:bg-tile flex items-center gap-2.5 cursor-pointer"
                      >
                        <Heart className="w-4 h-4 text-badge" />
                        <span>المفضلة</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onNavigate('profile');
                          setUserDropdownOpen(false);
                        }}
                        className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-ink hover:bg-tile flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <User className="w-4 h-4 text-brand" />
                          <span>حسابي</span>
                        </span>
                        <span className="text-[13px] font-bold text-brand">
                          {userProfile.walletBalance ?? 0} ج.م
                        </span>
                      </button>

                      {(isCourier || matchedCourier || isAdmin) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onNavigate('courier_portal');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-ink hover:bg-tile flex items-center gap-2.5 cursor-pointer"
                        >
                          <Bike className="w-4 h-4 text-brand" />
                          <span>{isCourierLeader && !isAdmin ? 'بوابة قائد المناديب' : 'بوابة الكابتن'}</span>
                        </button>
                      )}

                      {Boolean(currentUser && isAdmin) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onNavigate('admin_dashboard');
                            setUserDropdownOpen(false);
                          }}
                          className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-brand hover:bg-mint-soft flex items-center gap-2.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>لوحة تحكم الإدارة</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => {
                          await logout();
                          setUserDropdownOpen(false);
                          onNavigate('home');
                        }}
                        className="w-full px-4 min-h-[44px] text-start text-[14px] font-bold text-badge hover:bg-hibiscus-light flex items-center gap-2.5 border-t border-sand mt-1 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>تسجيل الخروج</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] px-3 rounded-full hover:bg-tile text-ink text-[14px] font-bold flex items-center gap-1.5 active:scale-[.98] transition-all duration-120 cursor-pointer"
              >
                <User className="w-4 h-4 text-ink shrink-0" />
                <span>تسجيل الدخول</span>
              </button>
            )}

            {/* Hamburger Button on <1024px (768–1023px and <768px) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={
                mobileMenuOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'
              }
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-[12px] bg-field flex items-center justify-center text-ink active:scale-[.98] transition-transform duration-120 cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Row 2 (<768px): Full-width Search Bar + Location Bar */}
        <div className="md:hidden pb-3 pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-soft absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="ابحث عن مطعم، نوع أكلة، أو منتج"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="ابحث عن مطعم، نوع أكلة، أو منتج..."
              className="w-full ps-10 pe-9 min-h-[44px] bg-field rounded-full text-[16px] font-medium text-ink placeholder:text-ink-soft focus:bg-paper border border-transparent focus:border-brand focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchInput('')}
                aria-label="مسح البحث"
                className="absolute end-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-ink-soft"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            aria-label={`منطقة التوصيل الحالية: ${selectedLocation.label || 'فاقوس - الشرقية'}. اضغط لتغيير المنطقة`}
            className="sm:hidden flex items-center justify-between gap-2 px-4 min-h-[44px] rounded-full bg-field text-ink text-[13px] font-bold active:scale-[.98] transition-transform duration-120"
          >
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="w-4 h-4 text-brand shrink-0" />
              <span className="truncate">
                {selectedLocation.label || 'فاقوس - الشرقية'}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-ink-soft shrink-0" />
          </button>
        </div>
      </nav>

      {/* Tablet & Mobile Hamburger Menu (<1024px) */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-paper border-t border-sand px-4 py-3 space-y-1">
          {userProfile && (
            <button
              type="button"
              onClick={() => {
                onNavigate('profile');
                setMobileMenuOpen(false);
              }}
              className="w-full p-3 mb-2 rounded-[12px] bg-mint-soft border border-mint flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5 text-brand">
                <Coins className="w-4 h-4" />
                <span className="text-[13px] font-bold">رصيد محفظة أوردرك</span>
              </div>
              <span className="text-[15px] font-extrabold text-brand">
                {userProfile.walletBalance ?? 0} ج.م
              </span>
            </button>
          )}

          {/* On Mobile (<768px), 'home' and 'offers' are in BottomNav so we hide them here as requested ("ويُخفى رابط الصفحة الذي صار موجودًا فيه") */}
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              setMobileMenuOpen(false);
            }}
            className="hidden md:flex w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile items-center gap-2"
          >
            <Home className="w-4 h-4 text-brand" />
            <span>الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCategoriesPage}
            className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile flex items-center gap-2"
          >
            <LayoutGrid className="w-4 h-4 text-brand" />
            <span>تصفح الأقسام</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('offers');
              setMobileMenuOpen(false);
            }}
            className="hidden md:flex w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile items-center gap-2"
          >
            <Tag className="w-4 h-4 text-brand" />
            <span>العروض</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('about');
              setMobileMenuOpen(false);
            }}
            className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile flex items-center gap-2"
          >
            <Users className="w-4 h-4 text-brand" />
            <span>من نحن</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('custom_order');
              setMobileMenuOpen(false);
            }}
            className="hidden md:flex w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-brand hover:bg-tile items-center gap-2"
          >
            <Bike className="w-4 h-4" />
            <span>اطلب أي حاجة (مندوب خاص)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('join_partner');
              setMobileMenuOpen(false);
            }}
            className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4 text-brand" />
            <span>انضم كشريك أو كابتن توصيل</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('support');
              setMobileMenuOpen(false);
            }}
            className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-ink hover:bg-tile flex items-center gap-2"
          >
            <HelpCircle className="w-4 h-4 text-ink-soft" />
            <span>المساعدة والدعم الفني</span>
          </button>

          {Boolean(currentUser && (isCourier || matchedCourier)) && (
            <button
              type="button"
              onClick={() => {
                onNavigate('courier_portal');
                setMobileMenuOpen(false);
              }}
              className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-brand bg-mint-soft flex items-center gap-2 cursor-pointer"
            >
              <Bike className="w-4 h-4" />
              <span>{isCourierLeader && !isAdmin ? 'بوابة قائد المناديب' : 'بوابة الكابتن'}</span>
            </button>
          )}

          {Boolean(currentUser && isAdmin) && (
            <button
              type="button"
              onClick={() => {
                onNavigate('admin_dashboard');
                setMobileMenuOpen(false);
              }}
              className="w-full px-3 min-h-[44px] rounded-[12px] text-start text-[15px] font-bold text-brand bg-mint-soft flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>لوحة تحكم الإدارة</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
