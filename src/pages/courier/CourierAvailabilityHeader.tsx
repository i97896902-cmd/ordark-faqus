import React from 'react';
import { Bell, MapPin, Shield, Star, User } from 'lucide-react';
import { CourierStatus, DeliveryCourier } from '../../types';

interface CourierAvailabilityHeaderProps {
  activeCourier: DeliveryCourier;
  couriers: DeliveryCourier[];
  canSelectOtherCouriers: boolean;
  onSelectCourier: (id: string) => void;
  onStatusChange: (status: CourierStatus) => Promise<void>;
  onOpenAdmin?: () => void;
}

export const CourierAvailabilityHeader: React.FC<CourierAvailabilityHeaderProps> = ({
  activeCourier,
  couriers,
  canSelectOtherCouriers,
  onSelectCourier,
  onStatusChange,
  onOpenAdmin,
}) => {
  const isOffline = activeCourier.status === 'offline';
  const isBusy = activeCourier.status === 'busy';

  return (
    <div className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          {activeCourier.avatar ? (
            <img
              src={activeCourier.avatar}
              alt={activeCourier.name}
              className="w-12 h-12 rounded-full object-cover border-2 border-[#0B6B4C] shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center font-extrabold text-lg shrink-0">
              <User className="w-6 h-6" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#17231E] truncate">
                {activeCourier.name}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F2F7F4] text-[#0B6B4C] text-xs font-extrabold">
                كود {activeCourier.code}
              </span>
            </div>

            <div className="flex items-center gap-3 text-sm text-[#5E6D66] mt-0.5 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0B6B4C]" />
                <span className="truncate max-w-[200px]">
                  {activeCourier.currentZone || 'فاقوس'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#17231E]">
                <Star className="w-3.5 h-3.5 text-[#D97706] fill-[#D97706]" />
                <span>{(activeCourier.rating || 5).toFixed(1).replace('.', '٫')}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Availability Toggle: متاح / مش متاح */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div
            role="group"
            aria-label="حالة الاتصال"
            className="inline-flex p-1 rounded-[14px] bg-[#F1F4F2] border border-[#DCE3DF] w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onStatusChange(isBusy ? 'busy' : 'available')}
              className={`flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-[10px] text-base font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                !isOffline
                  ? 'bg-[#0B6B4C] text-white shadow-xs'
                  : 'text-[#5E6D66] hover:text-[#17231E]'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  !isOffline ? 'bg-[#86EFAC]' : 'bg-[#94A3B8]'
                }`}
              />
              <span>{isBusy ? 'متاح (في طلب)' : 'متاح'}</span>
            </button>

            <button
              type="button"
              onClick={() => onStatusChange('offline')}
              className={`flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-[10px] text-base font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                isOffline
                  ? 'bg-[#B91C1C] text-white shadow-xs'
                  : 'text-[#5E6D66] hover:text-[#17231E]'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isOffline ? 'bg-[#FCA5A5]' : 'bg-[#94A3B8]'
                }`}
              />
              <span>مش متاح</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sound indicator & Admin courier switcher if applicable */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0F3F1] flex-wrap text-xs sm:text-sm text-[#5E6D66]">
        <div className="flex items-center gap-1.5">
          <Bell className="w-4 h-4 text-[#0B6B4C]" />
          <span>
            {isOffline
              ? 'أنت مش متاح الآن — لن تصلك إشعارات أو طلبات جديدة'
              : activeCourier.notificationSoundEnabled !== false
              ? 'الإشعارات الصوتية للطلبات الجديدة مفعلة'
              : 'الإشعارات الصوتية مكتومة من الإعدادات'}
          </span>
        </div>

        {canSelectOtherCouriers && couriers.length > 1 && (
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0B6B4C]" />
            <select
              aria-label="اختيار المندوب"
              value={activeCourier.id}
              onChange={(e) => onSelectCourier(e.target.value)}
              className="px-3 py-1.5 rounded-[10px] border border-[#DCE3DF] bg-[#F8FAF9] text-sm font-bold text-[#17231E]"
            >
              {couriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.status === 'offline' ? 'مش متاح' : 'متاح'})
                </option>
              ))}
            </select>
            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3 py-1.5 rounded-[10px] bg-[#F2F7F4] text-[#0B6B4C] font-bold hover:bg-[#E4EFE9] cursor-pointer"
              >
                لوحة الإدارة
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
