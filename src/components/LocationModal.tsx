import React, { useState } from 'react';
import { MapPin, X, Check, Search } from 'lucide-react';
import {
  useLocation,
  POPULAR_CITIES,
  DeliveryLocation,
} from '../context/LocationContext';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useInputFocusScroll, useVisualViewport } from '../hooks/useVisualViewport';

export const LocationModal: React.FC = () => {
  const {
    isLocationModalOpen,
    setIsLocationModalOpen,
    selectedLocation,
    setLocation,
  } = useLocation();

  const dialogRef = useDialogAccessibility(isLocationModalOpen, () =>
    setIsLocationModalOpen(false)
  );
  const { viewportHeight } = useVisualViewport(isLocationModalOpen);
  const handleInputFocus = useInputFocusScroll();

  const [search, setSearch] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  if (!isLocationModalOpen) return null;

  const filteredCities = POPULAR_CITIES.filter(
    (c) =>
      c.city.toLowerCase().includes(search.toLowerCase()) ||
      c.district.toLowerCase().includes(search.toLowerCase()) ||
      c.label.toLowerCase().includes(search.toLowerCase())
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCity.trim() || !customDistrict.trim()) return;
    const loc: DeliveryLocation = {
      city: customCity.trim(),
      district: customDistrict.trim(),
      label: `${customCity.trim()} - ${customDistrict.trim()}`,
    };
    setLocation(loc);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsLocationModalOpen(false);
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-modal-title"
        tabIndex={-1}
        style={{ maxHeight: `${Math.max(280, Math.round(viewportHeight - 16))}px` }}
        className="relative w-full sm:max-w-md bg-white rounded-t-[14px] sm:rounded-[14px] overflow-hidden border border-sand flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-sand bg-paper shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 id="location-modal-title" className="text-[17px] font-bold text-ink">
                اختر موقع التوصيل
              </h2>
              <p className="text-[13px] text-ink-muted">
                لعرض المتاجر المفتوحة في منطقتك داخل فاقوس
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(false)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-muted hover:text-ink rounded-[8px]"
            aria-label="إغلاق نافذة اختيار الموقع"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 pb-safe">
          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2" />
            <label htmlFor="location-search-input" className="sr-only">
              ابحث عن المدينة أو الحي
            </label>
            <input
              id="location-search-input"
              type="search"
              placeholder="ابحث عن المنطقة أو الشارع..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={handleInputFocus}
              className="w-full ps-10 pe-4 min-h-[44px] bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white scroll-mb-24"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[13px] font-semibold text-ink-muted">
              مناطق التوصيل في فاقوس
            </div>
            <div className="space-y-1">
              {filteredCities.map((item, idx) => {
                const isSelected =
                  selectedLocation.city === item.city &&
                  selectedLocation.district === item.district;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLocation(item)}
                    className={`w-full min-h-[48px] flex items-center justify-between p-3 rounded-[8px] text-start transition-colors ${
                      isSelected
                        ? 'bg-brand-light text-brand border border-brand font-semibold'
                        : 'hover:bg-paper text-ink border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-brand text-white'
                            : 'bg-paper text-ink-muted'
                        }`}
                      >
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] truncate">{item.label}</div>
                        <div className="text-[13px] text-ink-muted truncate">
                          {item.city}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-brand shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-sand">
            {!showCustomForm ? (
              <button
                type="button"
                onClick={() => setShowCustomForm(true)}
                className="w-full min-h-[44px] text-center text-[15px] font-semibold text-brand bg-brand-light rounded-[8px]"
              >
                + إدخال منطقة أخرى في فاقوس
              </button>
            ) : (
              <form onSubmit={handleCustomSubmit} className="space-y-3 pt-1">
                <div className="text-[13px] font-bold text-ink">موقع مخصص:</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="custom-city-input" className="sr-only">
                      المدينة
                    </label>
                    <input
                      id="custom-city-input"
                      type="text"
                      placeholder="المدينة (مثال: فاقوس)"
                      value={customCity}
                      onChange={(e) => setCustomCity(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      className="w-full px-3 min-h-[44px] text-[16px] bg-paper border border-sand rounded-[8px] focus:outline-none focus:border-brand focus:bg-white scroll-mb-24"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-district-input" className="sr-only">
                      الحي أو الشارع
                    </label>
                    <input
                      id="custom-district-input"
                      type="text"
                      placeholder="الحي / الشارع (مثال: كفر البلاسي)"
                      value={customDistrict}
                      onChange={(e) => setCustomDistrict(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      className="w-full px-3 min-h-[44px] text-[16px] bg-paper border border-sand rounded-[8px] focus:outline-none focus:border-brand focus:bg-white scroll-mb-24"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] bg-brand text-white rounded-[8px] text-[15px] font-semibold"
                  >
                    حفظ الموقع
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="px-4 min-h-[44px] text-ink-muted hover:bg-paper rounded-[8px] text-[15px]"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
