import React, { useState } from 'react';
import {
  Store,
  Truck,
  CheckCircle2,
  TrendingUp,
  FileCheck,
  Send,
  Zap,
} from 'lucide-react';
import { StoreCategory } from '../types';

export const JoinPartnerPage: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);

  // Store form states
  const [storeName, setStoreName] = useState('');
  const [storeCategory, setStoreCategory] = useState<StoreCategory>('restaurant');
  const [storeArea, setStoreArea] = useState('شارع الدروس - فاقوس');
  const [storePhone, setStorePhone] = useState('010');
  const [storeNotes, setStoreNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-paper rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden ">
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
            <Zap className="w-3.5 h-3.5" />
            انضم لشبكة متاجر أوردرك فاقوس 🇪🇬
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white leading-tight">
            شريك نجاح أوردرك في فاقوس
          </h1>
          <p className="text-xs sm:text-sm text-paper max-w-2xl leading-relaxed">
            إذا كنت صاحب مطعم أو سوبر ماركت أو كافيه وتريد زيادة مبيعاتك وأرباحك والوصول لآلاف العملاء في فاقوس، أوردرك هي وجهتك الأولى.
          </p>
        </div>
      </div>

      {/* Store Advantages */}
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-[14px] p-5 border border-sand  space-y-2">
            <div className="w-10 h-10 rounded-[8px] bg-brand-light text-brand flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-ink">مضاعفة مبيعاتك في فاقوس</h3>
            <p className="text-[13px] text-ink-muted leading-relaxed">
              الوصول لعشرات الآلاف من عملاء فاقوس ومحافظة الشرقية بسهولة عبر تطبيق وموقع أوردرك.
            </p>
          </div>

          <div className="bg-white rounded-[14px] p-5 border border-sand  space-y-2">
            <div className="w-10 h-10 rounded-[8px] bg-sky-100 text-sky-700 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-ink">خدمة توصيل متكاملة داخل فاقوس</h3>
            <p className="text-[13px] text-ink-muted leading-relaxed">
              نوفر تغطية توصيل منظمة وسريعة لطلبات عملائك في مختلف مناطق فاقوس والقرى المحيطة.
            </p>
          </div>

          <div className="bg-white rounded-[14px] p-5 border border-sand  space-y-2">
            <div className="w-10 h-10 rounded-[8px] bg-warning-light text-warning flex items-center justify-center">
              <FileCheck className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-ink">لوحة تحكم ذكية مجانية</h3>
            <p className="text-[13px] text-ink-muted leading-relaxed">
              إدارة كاملة للمنيو والأسعار، تتبع مباشر للأرباح والمبيعات، وتنبيهات صوتية فور وصول كل أوردر.
            </p>
          </div>
        </div>

        {/* Store Registration Form */}
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-sand  space-y-6">
          <div className="border-b border-sand pb-3 flex items-center gap-2">
            <Store className="w-5 h-5 text-brand shrink-0" />
            <div>
              <h2 className="text-base font-bold text-ink">طلب تسجيل وانضمام متجر في فاقوس</h2>
              <p className="text-xs text-ink-muted mt-0.5">املأ البيانات التالية وسيتواصل معك فريق الشراكات خلال 24 ساعة لتفعيل متجرك.</p>
            </div>
          </div>

          {submitted ? (
            <div className="p-8 bg-brand-light border border-brand rounded-[14px] text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-brand mx-auto" />
              <h3 className="text-base font-bold text-brand">تم إرسال طلب انضمام متجرك بنجاح!</h3>
              <p className="text-xs text-brand max-w-md mx-auto leading-relaxed">
                شكراً لاختيارك أوردرك فاقوس. سيقوم مسؤول الشراكات بالتواصل معك على رقم الهاتف المرفق لتجهيز المنيو وتفعيل المتجر فوراً.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-3 px-5 py-2 bg-brand hover:bg-brand text-white rounded-[8px] text-xs font-bold transition-all"
              >
                تسجيل متجر آخر
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-ink block mb-1">
                    اسم المتجر أو المطعم *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="مثال: مطعم شاورما الريف فاقوس"
                    className="w-full px-4 py-2.5 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-ink block mb-1">
                    نشاط وتصنيف المتجر *
                  </label>
                  <select
                    value={storeCategory}
                    onChange={(e) => setStoreCategory(e.target.value as StoreCategory)}
                    className="w-full px-4 py-2.5 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all"
                  >
                    <option value="restaurant">مطعم (مشويات، بيتزا، برجر، أكلات شعبية)</option>
                    <option value="cafe">كافيه ومشروبات وحلويات</option>
                    <option value="supermarket">سوبر ماركت ومواد غذائية</option>
                    <option value="bakery">مخبز وحلواني</option>
                    <option value="grocery">بقالة وخضروات وفاكهة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-ink block mb-1">
                    عنوان ومقر المتجر في فاقوس *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeArea}
                    onChange={(e) => setStoreArea(e.target.value)}
                    placeholder="مثال: شارع الدروس بجوار بنك القاهرة"
                    className="w-full px-4 py-2.5 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-ink block mb-1">
                    رقم الموبايل للتواصل والواتساب *
                  </label>
                  <input
                    type="tel"
                    required
                    value={storePhone}
                    onChange={(e) => setStorePhone(e.target.value)}
                    placeholder="010XXXXXXXX"
                    className="w-full px-4 py-2.5 bg-paper border border-sand rounded-[8px] text-[16px] font-mono focus:outline-none focus:border-brand focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  ملاحظات أو قائمة أصناف مقترحة (اختياري)
                </label>
                <textarea
                  rows={3}
                  value={storeNotes}
                  onChange={(e) => setStoreNotes(e.target.value)}
                  placeholder="اكتب نبذة عن أشهر الوجبات، أو متوسط أسعار وجباتك..."
                  className="w-full p-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-brand hover:bg-brand text-white rounded-[8px] font-bold text-xs  shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all"
              >
                <Send className="w-4 h-4" />
                <span>إرسال طلب الانضمام كمتجر شريك</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
