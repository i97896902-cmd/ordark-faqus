import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  Clock,
  Percent,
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
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');

  // Flash deal countdown simulation (hours, minutes, seconds)
  const [timeLeft, setTimeLeft] = useState({ hours: 4, minutes: 27, seconds: 45 });

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
        if (prev.minutes > 0) return { ...prev, minutes: 59, seconds: 59 };
        if (prev.hours > 0) return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        return { hours: 6, minutes: 0, seconds: 0 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Additional curated promotional vouchers for Faqous
  const allVouchers = [
    {
      code: 'FACOUS20',
      title: 'خصم 20% على طلبات الطعام',
      description: 'يسري على جميع مطاعم المشويات والبرجر والبيتزا في فاقوس للطلبات فوق 100 ج.م',
      discount: '20% خصم',
      category: 'restaurant',
      badge: 'الأكثر استخداماً',
      minOrder: 100,
    },
    {
      code: 'FACOUS50',
      title: 'وفر 50 ج.م على طلبك العائلي',
      description: 'خصم مباشر 50 ج.م عند الطلب بقيمة 250 ج.م أو أكثر من أي متجر في فاقوس',
      discount: '50 ج.م كاش',
      category: 'all',
      badge: 'عرض حصري',
      minOrder: 250,
    },
    {
      code: 'FREE_DELIVERY',
      title: 'توصيل مجاني بالكامل',
      description: 'احصل على توصيل مجاني لباب بيتك داخل فاقوس لأول 3 طلبات',
      discount: 'توصيل 0 ج.م',
      category: 'all',
      badge: 'للمستخدمين الجدد',
      minOrder: 50,
    },
    {
      code: 'MARKET15',
      title: 'خصم 15% على مقاضي السوبر ماركت',
      description: 'وفر على طلبات البقالة والألبان والمنظفات من كبرى متاجر السوبر ماركت في فاقوس',
      discount: '15% خصم',
      category: 'supermarket',
      badge: 'مقاضي الأسبوع',
      minOrder: 150,
    },
    {
      code: 'SWEET10',
      title: 'خصم 10% على الحلويات والتورت',
      description: 'استمتع بأشهى الحلويات الشرقية والغربية من حلوانية فاقوس بخصم فوري',
      discount: '10% خصم',
      category: 'bakery',
      badge: 'عطلة الأسبوع',
      minOrder: 80,
    },
  ];

  const filteredVouchers = selectedCategoryFilter === 'all'
    ? allVouchers
    : allVouchers.filter((v) => v.category === selectedCategoryFilter || v.category === 'all');

  return (
    <div className="space-y-8 pb-20">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-paper rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden ">
        <div className="absolute -top-24 -end-24 w-96 h-96 bg-warning-light rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
              <Percent className="w-3.5 h-3.5" />
              أحدث العروض والكوبونات في فاقوس 🇪🇬
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white">
              وفر أكثر مع أوردرك فاقوس
            </h1>
            <p className="text-xs sm:text-sm text-paper max-w-xl">
              انسخ كود الخصم بضغطة زر وطبقه مباشرة في سلة المشتريات لتستمتع بأقوى التخفيضات اليومية.
            </p>
          </div>

          {/* Flash Deals Countdown Clock */}
          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-[14px] p-4 sm:p-5 text-center shrink-0 space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-xs text-warning font-bold">
              <Clock className="w-4 h-4" />
              <span>تنتهي عروض الساعات الذهبية خلال:</span>
            </div>
            <div className="flex items-center justify-center gap-2 font-mono text-xl font-bold text-white">
              <span className="px-2.5 py-1.5 bg-black/40 rounded-[8px]">
                {String(timeLeft.hours).padStart(2, '0')}
              </span>
              <span>:</span>
              <span className="px-2.5 py-1.5 bg-black/40 rounded-[8px]">
                {String(timeLeft.minutes).padStart(2, '0')}
              </span>
              <span>:</span>
              <span className="px-2.5 py-1.5 bg-black/40 rounded-[8px] text-warning">
                {String(timeLeft.seconds).padStart(2, '0')}
              </span>
            </div>
            <div className="text-[13px] text-paper">ساعة • دقيقة • ثانية</div>
          </div>
        </div>
      </div>

      {/* Category filter tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {[
          { id: 'all', label: 'جميع العروض' },
          { id: 'restaurant', label: 'عروض المطاعم' },
          { id: 'supermarket', label: 'عروض السوبر ماركت' },
          { id: 'bakery', label: 'عروض الحلويات' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedCategoryFilter(tab.id)}
            className={`px-4 py-2.5 rounded-[14px] text-xs font-bold transition-all border shrink-0 ${
              selectedCategoryFilter === tab.id
                ? 'bg-brand text-white border-brand  shadow-emerald-600/20'
                : 'bg-white text-ink border-sand hover:border-brand hover:bg-brand-light'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Voucher Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredVouchers.map((voucher) => {
          const isCopied = copiedCode === voucher.code;

          return (
            <div
              key={voucher.code}
              className="bg-white rounded-[14px] p-6 border border-sand hover:border-brand hover: transition-all flex flex-col justify-between space-y-5 relative overflow-hidden group"
            >
              {/* Corner decorative notch */}
              <div className="absolute top-0 end-0 bg-brand text-white text-[13px] font-bold px-3 py-1 rounded-br-2xl">
                {voucher.discount}
              </div>

              <div className="space-y-3 pt-3">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-warning-light text-warning">
                    {voucher.badge}
                  </span>
                  <span className="text-[13px] text-ink-muted">
                    الحد الأدنى: {voucher.minOrder} ج.م
                  </span>
                </div>

                <h3 className="text-base font-bold text-ink group-hover:text-brand transition-colors">
                  {voucher.title}
                </h3>

                <p className="text-xs text-ink-muted leading-relaxed">
                  {voucher.description}
                </p>
              </div>

              {/* Code Box & Copy button */}
              <div className="pt-3 border-t border-sand flex items-center justify-between gap-3">
                <div className="px-3 py-2 bg-paper border border-sand rounded-[8px] font-mono font-bold text-sm text-ink tracking-wider">
                  {voucher.code}
                </div>

                <button
                  onClick={() => copyToClipboard(voucher.code)}
                  className={`px-4 py-2.5 rounded-[8px] text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 ${
                    isCopied
                      ? 'bg-brand text-white '
                      : 'bg-brand-light hover:bg-brand-light text-brand border border-brand'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>تم النسخ!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ الكوبون</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Featured Stores with Free or Low Delivery in Faqous */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">متاجر بتوصيل مجاني أو مخفض في فاقوس</h2>
            <p className="text-xs text-ink-muted">اطلب الآن ووفر رسوم التوصيل لباب بيتك</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {stores
            .filter((s) => s.deliveryFee === 0 || s.deliveryFee <= 10)
            .slice(0, 6)
            .map((store) => (
              <div
                key={store.id}
                onClick={() => onSelectStore(store)}
                className="bg-white rounded-[14px] p-4 border border-sand hover:border-brand hover: transition-all cursor-pointer flex items-center gap-3.5 group"
              >
                <img
                  src={store.logo}
                  alt={store.name}
                  className="w-14 h-14 rounded-[8px] object-cover border border-sand  transition-transform"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-ink truncate group-hover:text-brand">
                    {store.name}
                  </div>
                  <div className="text-[13px] text-ink-muted mt-0.5">{store.categoryNameAr}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[13px] font-bold text-brand bg-brand-light px-2 py-0.5 rounded-md">
                      {store.deliveryFee === 0 ? 'توصيل مجاني' : `توصيل ${store.deliveryFee} ج.م`}
                    </span>
                    <span className="text-[13px] text-ink-muted">
                      {store.deliveryTimeMinutes} دقيقة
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
