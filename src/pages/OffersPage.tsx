import React, { useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Store as StoreIcon,
  Sparkles,
} from 'lucide-react';
import { Offer, Store } from '../types';

interface OffersPageProps {
  offers: Offer[];
  stores: Store[];
  onSelectStore: (store: Store) => void;
  onNavigateToCategory: (category: string) => void;
}

export const OffersPage: React.FC<OffersPageProps> = ({
  offers: _offers,
  stores,
  onSelectStore,
  onNavigateToCategory: _onNavigateToCategory,
}) => {
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');

  const filteredStores =
    selectedCategoryFilter === 'all'
      ? stores
      : stores.filter((s) => s.category === selectedCategoryFilter);

  return (
    <div className="space-y-8 pb-20">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-brand-deep rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
              <Sparkles className="w-3.5 h-3.5" />
              متاجر ومطاعم فاقوس المعتمدة
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white">
              اطلب من أفضل مطاعم ومتاجر فاقوس!
            </h1>
            <p className="text-xs sm:text-sm text-paper max-w-xl leading-relaxed">
              تصفّح المنيو الكامل بأسعار المتاجر المباشرة، وأكّد طلبك بسهولة، وستحدد الإدارة سعر التوصيل المناسب لموقعك وتُظهره لك في شاشة التتبع فور تأكيد الطلب.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-[14px] p-5 text-center shrink-0 space-y-2 min-w-[220px]">
            <div className="w-12 h-12 rounded-full bg-white/20 text-white flex items-center justify-center mx-auto">
              <Bike className="w-6 h-6" />
            </div>
            <div className="text-base font-bold text-white">
              توصيل حسب موقعك بدقة
            </div>
            <div className="text-xs text-paper flex items-center justify-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber" />
              <span>يُحدد سعر التوصيل بعد تأكيد الطلب</span>
            </div>
          </div>
        </div>
      </div>

      {/* How It Works */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-[14px] p-5 border border-sand space-y-2">
          <div className="text-xs font-bold text-brand">الخطوة 1</div>
          <h3 className="text-base font-bold text-ink">اختر مطعمك المفضل</h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            تصفّح مطاعم ومقاهي وحلوانية فاقوس وأضف وجباتك المفضلة إلى السلة.
          </p>
        </div>
        <div className="bg-white rounded-[14px] p-5 border border-sand space-y-2">
          <div className="text-xs font-bold text-brand">الخطوة 2</div>
          <h3 className="text-base font-bold text-ink">أرسل الطلب بدون تعقيد</h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            سجّل اسمك وموبايلك وعنوانك وأكّد الطلب، وستقوم الإدارة بمراجعته وتحديد سعر التوصيل.
          </p>
        </div>
        <div className="bg-white rounded-[14px] p-5 border border-sand space-y-2">
          <div className="text-xs font-bold text-brand">الخطوة 3</div>
          <h3 className="text-base font-bold text-ink">استلم طلبك لباب البيت</h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            بمجرد التأكيد يظهر لك سعر التوصيل والإجمالي النهائي مباشرة في صفحة تتبع الطلب.
          </p>
        </div>
      </div>

      {/* Category filter tabs for Stores */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink flex items-center gap-2">
              <StoreIcon className="w-5 h-5 text-brand" />
              <span>اطلب الآن من متاجر فاقوس</span>
            </h2>
            <p className="text-xs text-ink-muted">
              جميع المطاعم والمحلات المتاحة للطلب الفوري في فاقوس
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'restaurant', label: 'المطاعم' },
              { id: 'bakery', label: 'الحلويات والمخابز' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedCategoryFilter(tab.id)}
                className={`px-4 py-2 rounded-[10px] text-xs font-bold transition-all border shrink-0 ${
                  selectedCategoryFilter === tab.id
                    ? 'bg-brand text-white border-brand'
                    : 'bg-white text-ink border-sand hover:border-brand'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {filteredStores.map((store) => (
            <div
              key={store.id}
              onClick={() => onSelectStore(store)}
              className="bg-white rounded-[14px] p-4 border border-sand hover:border-brand transition-all cursor-pointer flex items-center gap-3.5 group"
            >
              <img
                src={store.logo}
                alt={store.name}
                className="w-14 h-14 rounded-[8px] object-cover border border-sand transition-transform"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-ink truncate group-hover:text-brand">
                  {store.name}
                </div>
                <div className="text-[13px] text-ink-muted mt-0.5">
                  {store.categoryNameAr}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[12px] font-bold text-brand bg-brand-light px-2 py-0.5 rounded-md">
                    التوصيل يُحدد بعد تأكيد الطلب
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
