import React, { useEffect, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  Store as StoreIcon,
  Sparkles,
} from 'lucide-react';
import { Offer, Store } from '../types';
import {
  FAQOUS_DELIVERY_PROMO,
  isFaqousDeliveryPromoActive,
} from '../../shared';

interface OffersPageProps {
  offers: Offer[];
  stores: Store[];
  onSelectStore: (store: Store) => void;
  onNavigateToCategory: (category: string) => void;
}

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diff = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export const OffersPage: React.FC<OffersPageProps> = ({
  offers: _offers,
  stores,
  onSelectStore,
  onNavigateToCategory: _onNavigateToCategory,
}) => {
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isPromoActive = isFaqousDeliveryPromoActive(nowMs);
  const countdownText = isPromoActive
    ? formatRemainingTime(FAQOUS_DELIVERY_PROMO.expiresAtIso, nowMs)
    : null;

  const filteredStores =
    selectedCategoryFilter === 'all'
      ? stores
      : stores.filter((s) => s.category === selectedCategoryFilter);

  return (
    <div className="space-y-8 pb-20">
      {/* 1-Day 10 EGP Delivery Offer Hero Banner (falls back to welcome offer once expired) */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-brand-deep rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
              <Sparkles className="w-3.5 h-3.5" />
              {isPromoActive
                ? 'عرض خاص لمدة يوم واحد من النهارده في فاقوس'
                : 'هدية الترحيب للمستخدمين الجدد في فاقوس'}
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white">
              {isPromoActive
                ? 'التوصيل 10 جنيه لأي مكان داخل فاقوس!'
                : 'توصيل مجاني لأول أوردر لكل مستخدم جديد!'}
            </h1>
            <p className="text-xs sm:text-sm text-paper max-w-xl leading-relaxed">
              {isPromoActive
                ? 'بدلاً من 15 ج.م — يُطبّق سعر التوصيل الموحد 10 جنيه تلقائياً في سلة المشتريات على جميع الطلبات ولكل الأماكن داخل فاقوس لمدة يوم واحد فقط من النهارده، بدون أكواد أو شروط إضافية.'
                : 'بدون أكواد أو كوبونات وبدون حد أدنى إضافي — يُطبّق التوصيل المجاني تلقائياً في سلة المشتريات على أول طلب لك في أوردرك فاقوس (لمرة واحدة فقط).'}
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-[14px] p-5 text-center shrink-0 space-y-2 min-w-[220px]">
            <div className="w-12 h-12 rounded-full bg-white/20 text-white flex items-center justify-center mx-auto">
              <Bike className="w-6 h-6" />
            </div>
            <div className="text-lg font-bold text-white">
              {isPromoActive ? 'توصيل 10 ج.م فقط' : 'توصيل 0 ج.م تلقائياً'}
            </div>
            <div className="text-xs text-paper flex items-center justify-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber" />
              <span>
                {isPromoActive
                  ? 'لأي مكان داخل فاقوس (لمدة يوم واحد)'
                  : 'لأول أوردر لكل مستخدم جديد (مرة واحدة)'}
              </span>
            </div>
            {isPromoActive && countdownText && (
              <div className="pt-1.5 mt-1 border-t border-white/15 flex items-center justify-center gap-1.5 text-xs font-bold text-warning-light tabular-nums">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>متبقي:</span>
                <span dir="ltr" className="font-mono">
                  {countdownText}
                </span>
              </div>
            )}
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
          <h3 className="text-base font-bold text-ink">
            {isPromoActive
              ? 'التوصيل 10 جنيه يُطبّق تلقائياً'
              : 'توصيل مجاني يُطبّق تلقائياً'}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {isPromoActive
              ? 'بمجرد إضافة منتجاتك للسلة، يصبح سعر التوصيل 10 ج.م فقط لأي مكان داخل فاقوس بدون أي كود.'
              : 'بمجرد إضافة منتجات لأول طلب لك، يتحول سعر التوصيل تلقائياً إلى مجاني (0 ج.م) بدون أي كود.'}
          </p>
        </div>
        <div className="bg-white rounded-[14px] p-5 border border-sand space-y-2">
          <div className="text-xs font-bold text-brand">الخطوة 3</div>
          <h3 className="text-base font-bold text-ink">استلم طلبك لباب البيت</h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {isPromoActive
              ? 'العرض سارٍ لمدة يوم واحد فقط من النهارده لجميع العملاء ولأي عنوان داخل مدينة فاقوس.'
              : 'يسري العرض تلقائياً لأول أوردر فقط لكل مستخدم جديد في أوردرك فاقوس.'}
          </p>
        </div>
      </div>

      {/* Category filter tabs for Stores */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink flex items-center gap-2">
              <StoreIcon className="w-5 h-5 text-brand" />
              <span>
                {isPromoActive
                  ? 'اطلب الآن واستفد بعرض التوصيل 10 جنيه داخل فاقوس'
                  : 'اطلب الآن واستفد بالتوصيل المجاني لأول طلب'}
              </span>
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
                    {isPromoActive
                      ? 'عرض اليوم: توصيل 10 ج.م داخل فاقوس'
                      : 'أول طلب لك: توصيل مجاني'}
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
