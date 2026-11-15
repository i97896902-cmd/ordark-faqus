import React from 'react';
import { Home, Tag, ShoppingBag, User, Bike } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

interface BottomNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onOpenAuth: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentPage,
  onNavigate,
  onOpenAuth,
}) => {
  const { totalItemsCount, setIsCartDrawerOpen } = useCart();
  const { userProfile, isCourier, matchedCourier } = useAuth();

  const navItems = [
    {
      id: 'home',
      label: 'الرئيسية',
      icon: Home,
      onClick: () => onNavigate('home'),
      active: currentPage === 'home' || currentPage === 'store_detail',
    },
    {
      id: 'offers',
      label: 'العروض',
      icon: Tag,
      onClick: () => onNavigate('offers'),
      active: currentPage === 'offers',
    },
    {
      id: 'cart',
      label: 'السلة',
      icon: ShoppingBag,
      onClick: () => setIsCartDrawerOpen(true),
      active: false,
      badge: totalItemsCount > 0 ? totalItemsCount : undefined,
    },
    {
      id: 'custom_order',
      label: 'طلب خاص',
      icon: Bike,
      onClick: () => onNavigate('custom_order'),
      active: currentPage === 'custom_order',
    },
    ...(isCourier || matchedCourier
      ? [
          {
            id: 'courier_portal',
            label: 'بوابة الكابتن',
            icon: Bike,
            onClick: () => onNavigate('courier_portal'),
            active: currentPage === 'courier_portal',
          },
        ]
      : []),
    {
      id: 'profile',
      label: userProfile ? 'حسابي' : 'دخول',
      icon: User,
      onClick: () => {
        if (userProfile) {
          onNavigate('profile');
        } else {
          onOpenAuth();
        }
      },
      active: currentPage === 'profile',
    },
  ];

  return (
    <nav
      aria-label="التنقل السفلي"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-sand pb-safe"
    >
      <div
        className={`grid ${
          navItems.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
        } h-16 max-w-md mx-auto px-1`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] border-b-2 transition-colors ${
                item.active
                  ? 'text-brand border-brand font-bold'
                  : 'text-ink-muted border-transparent font-medium hover:text-ink'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -end-2.5 min-w-[20px] h-5 px-1 bg-badge text-paper text-[13px] font-bold rounded-full flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[13px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
