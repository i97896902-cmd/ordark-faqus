import React from 'react';
import { Bike, X, Mail } from 'lucide-react';
import { FAQOUS_ZONES } from '../../services/courierService';
import { useCourierRadar } from './useCourierRadar';

interface RadarCourierModalsProps {
  radar: ReturnType<typeof useCourierRadar>;
}

export const RadarCourierModals: React.FC<RadarCourierModalsProps> = ({ radar }) => {
  return (
    <>
      {radar.showAddModal && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-lg w-full p-6 border border-sand space-y-4">
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-ink">
                    إضافة عامل توصيل جديد وربط حسابه في Google
                  </h3>
                  <p className="text-[13px] text-ink-muted">
                    عند تسجيل دخول الكابتن بهذا الإيميل من جوجل تفتح له صفحته الخاصة تلقائياً
                  </p>
                </div>
              </div>
              <button
                onClick={() => radar.setShowAddModal(false)}
                className="p-1.5 rounded-[8px] bg-paper hover:bg-paper text-ink-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={radar.handleCreateCourier} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-ink block mb-1">اسم الكابتن *</label>
                  <input
                    type="text"
                    required
                    value={radar.newName}
                    onChange={(e) => radar.setNewName(e.target.value)}
                    placeholder="مثال: كابتن محمد عادل"
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="font-bold text-ink block mb-1">رقم الموبايل *</label>
                  <input
                    type="tel"
                    required
                    value={radar.newPhone}
                    onChange={(e) => radar.setNewPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand font-mono"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-brand-light border border-brand space-y-1.5">
                <label className="font-bold text-brand flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-brand" />
                  <span>إيميل Google الخاص بعامل التوصيل (لدخول صفحته تلقائياً) *</span>
                </label>
                <input
                  type="email"
                  required
                  value={radar.newEmail}
                  onChange={(e) => radar.setNewEmail(e.target.value)}
                  placeholder="courier.name@gmail.com"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-[8px] bg-white border border-brand focus:outline-none focus:border-brand font-mono text-end"
                />
                <p className="text-[13px] text-brand leading-relaxed">
                  بمجرد تسجيل دخول المندوب بحساب جوجل هذا، يتعرف عليه النظام فوراً ويفتح له واجهة عامل التوصيل الخاصة به فقط.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-ink block mb-1">كود الكابتن (اختياري)</label>
                  <input
                    type="text"
                    value={radar.newCode}
                    onChange={(e) => radar.setNewCode(e.target.value)}
                    placeholder="مثال: CAP-105"
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-ink block mb-1">نوع المركبة</label>
                  <select
                    value={radar.newVehicleType}
                    onChange={(e) =>
                      radar.setNewVehicleType(
                        e.target.value as 'motorcycle' | 'scooter' | 'bicycle' | 'car'
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand bg-white"
                  >
                    <option value="motorcycle">موتوسيكل</option>
                    <option value="scooter">سكوتر</option>
                    <option value="bicycle">دراجة</option>
                    <option value="car">سيارة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-ink block mb-1">وصف المركبة</label>
                  <input
                    type="text"
                    value={radar.newVehicleDesc}
                    onChange={(e) => radar.setNewVehicleDesc(e.target.value)}
                    placeholder="موتوسيكل هوجان 250 أسود"
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="font-bold text-ink block mb-1">منطقة التمركز الحالية</label>
                  <select
                    value={radar.newZoneId}
                    onChange={(e) => radar.setNewZoneId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand bg-white"
                  >
                    {FAQOUS_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-sand">
                <button
                  type="button"
                  onClick={() => radar.setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-[8px] bg-paper hover:bg-paper text-ink font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={radar.isSavingCourier}
                  className="px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand text-white font-bold"
                >
                  {radar.isSavingCourier ? 'جاري الإنشاء...' : 'حفظ وإنشاء صفحة المندوب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {radar.editingCourier && (
        <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-md w-full p-6 border border-sand space-y-4">
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-[14px] bg-brand text-white flex items-center justify-center">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-ink">
                    ربط إيميل Google للكابتن ({radar.editingCourier.code})
                  </h3>
                  <p className="text-[13px] text-ink-muted">
                    تخصيص حساب جوجل لفتح صفحة {radar.editingCourier.name} فقط عند الدخول
                  </p>
                </div>
              </div>
              <button
                onClick={() => radar.setEditingCourier(null)}
                className="p-1.5 rounded-[8px] bg-paper hover:bg-paper text-ink-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={radar.handleSaveCourierEmail} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-ink block mb-1">اسم الكابتن</label>
                <input
                  type="text"
                  required
                  value={radar.editNameInput}
                  onChange={(e) => radar.setEditNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="font-bold text-ink block mb-1">رقم هاتف الكابتن</label>
                <input
                  type="tel"
                  required
                  value={radar.editPhoneInput}
                  onChange={(e) => radar.setEditPhoneInput(e.target.value)}
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-[8px] border border-sand focus:outline-none focus:border-brand font-mono text-end"
                />
              </div>

              <div className="p-3.5 rounded-[14px] bg-brand-light border border-brand space-y-1.5">
                <label className="font-bold text-brand block">
                  البريد الإلكتروني لحساب Google (Gmail) الخاص بالكابتن *
                </label>
                <input
                  type="email"
                  required
                  value={radar.editEmailInput}
                  onChange={(e) => radar.setEditEmailInput(e.target.value)}
                  placeholder="example@gmail.com"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-[8px] bg-white border border-brand focus:outline-none focus:border-brand font-mono text-end text-ink"
                />
                <p className="text-[13px] text-brand leading-relaxed">
                  عندما يقوم الكابتن بتسجيل الدخول من جوجل بهذا الإيميل، سيفتح له البرنامج مباشرة واجهة صفحة عامل التوصيل الخاصة به ({radar.editingCourier.name}) فقط دون إظهار باقي الكباتن.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-sand">
                <button
                  type="button"
                  onClick={() => radar.setEditingCourier(null)}
                  className="px-4 py-2.5 rounded-[8px] bg-paper hover:bg-paper text-ink font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={radar.isUpdatingEmail}
                  className="px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand text-white font-bold"
                >
                  {radar.isUpdatingEmail ? 'جاري الحفظ...' : 'حفظ وربط الإيميل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
