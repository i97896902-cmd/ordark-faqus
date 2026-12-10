import React, { useState } from 'react';
import {
  Camera,
  FileCheck2,
  LogOut,
  MapPin,
  Settings,
  Star,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import { CourierDocuments, DeliveryCourier } from '../../types';
import { FAQOUS_ZONES } from '../../services/courierService';

interface CourierProfileTabProps {
  activeCourier: DeliveryCourier;
  isWatchingBrowserGps: boolean;
  onToggleRealGps: () => void;
  onSelectZone: (zone: (typeof FAQOUS_ZONES)[number]) => Promise<void>;
  onUpdateProfile: (updates: {
    name?: string;
    avatar?: string;
    vehicleType?: DeliveryCourier['vehicleType'];
    vehicleDescription?: string;
    plateNumber?: string;
    notificationSoundEnabled?: boolean;
    autoGpsEnabled?: boolean;
    documents?: CourierDocuments;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

const VEHICLE_LABELS: Record<DeliveryCourier['vehicleType'], string> = {
  motorcycle: 'موتوسيكل',
  scooter: 'سكوتر',
  bicycle: 'دراجة هوائية',
  car: 'سيارة',
};

function fileToCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.slice(0, 120000));
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.readAsDataURL(file);
  });
}

export const CourierProfileTab: React.FC<CourierProfileTabProps> = ({
  activeCourier,
  isWatchingBrowserGps,
  onToggleRealGps,
  onSelectZone,
  onUpdateProfile,
  onLogout,
}) => {
  const [name, setName] = useState(activeCourier.name);
  const [vehicleType, setVehicleType] = useState<DeliveryCourier['vehicleType']>(
    activeCourier.vehicleType || 'motorcycle'
  );
  const [plateNumber, setPlateNumber] = useState(activeCourier.plateNumber || '');
  const [saving, setSaving] = useState(false);

  const hasProfileChanges =
    name.trim() !== activeCourier.name ||
    vehicleType !== activeCourier.vehicleType ||
    plateNumber.trim() !== (activeCourier.plateNumber || '');

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      await onUpdateProfile({
        name: name.trim() || activeCourier.name,
        vehicleType,
        vehicleDescription: VEHICLE_LABELS[vehicleType],
        plateNumber: plateNumber.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file);
    await onUpdateProfile({ avatar: dataUrl });
  };

  const handleDocumentUpload = async (
    kind: 'license' | 'nationalId',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file);
    const docs: CourierDocuments = {
      ...(activeCourier.documents || {}),
      ...(kind === 'license'
        ? { licenseImage: dataUrl, licenseStatus: 'uploaded' as const }
        : { nationalIdImage: dataUrl, nationalIdStatus: 'uploaded' as const }),
    };
    await onUpdateProfile({ documents: docs });
  };

  const renderDocStatusLabel = (status?: CourierDocuments['licenseStatus']) => {
    if (status === 'verified') {
      return (
        <span className="px-2.5 py-1 rounded-full bg-[#E8F5EF] text-[#0B6B4C] text-xs font-extrabold">
          معتمد من الإدارة
        </span>
      );
    }
    if (status === 'uploaded' || status === 'pending') {
      return (
        <span className="px-2.5 py-1 rounded-full bg-[#FFF8EB] text-[#92400E] text-xs font-extrabold">
          تم الرفع — قيد المراجعة
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full bg-[#F1F4F2] text-[#5E6D66] text-xs font-bold">
        غير مرفوع
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Avatar, Name, Rating */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] flex flex-col sm:flex-row items-center gap-4">
        <div className="relative">
          {activeCourier.avatar ? (
            <img
              src={activeCourier.avatar}
              alt={activeCourier.name}
              className="w-20 h-20 rounded-full object-cover border-2 border-[#0B6B4C]"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center">
              <User className="w-10 h-10" />
            </div>
          )}
          <label className="absolute -bottom-1 -left-1 w-8 h-8 rounded-full bg-[#0B6B4C] text-white flex items-center justify-center cursor-pointer shadow-sm">
            <Camera className="w-4 h-4" />
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex-1 text-center sm:text-right space-y-1">
          <h3 className="text-xl font-extrabold text-[#17231E]">{activeCourier.name}</h3>
          <div className="text-base font-bold text-[#5E6D66]">{activeCourier.phone}</div>
          <div className="flex items-center justify-center sm:justify-start gap-3 pt-1">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFF8EB] text-[#92400E] text-sm font-extrabold">
              <Star className="w-4 h-4 text-[#D97706] fill-[#D97706]" />
              <span>التقييم: {(activeCourier.rating || 5).toFixed(1).replace('.', '٫')}</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-[#F2F7F4] text-[#0B6B4C] text-sm font-extrabold">
              كود {activeCourier.code}
            </span>
          </div>
        </div>
      </div>

      {/* Vehicle & Plate */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
          <Truck className="w-5 h-5 text-[#0B6B4C]" />
          <span>بيانات المركبة والاسم</span>
        </h3>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="block text-base font-bold text-[#17231E]">
              اسم المندوب
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 text-base font-bold rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="profile-vehicle" className="block text-base font-bold text-[#17231E]">
                نوع المركبة
              </label>
              <select
                id="profile-vehicle"
                value={vehicleType}
                onChange={(e) =>
                  setVehicleType(e.target.value as DeliveryCourier['vehicleType'])
                }
                className="w-full px-4 py-3 text-base font-bold rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
              >
                <option value="motorcycle">موتوسيكل</option>
                <option value="scooter">سكوتر</option>
                <option value="bicycle">دراجة هوائية</option>
                <option value="car">سيارة</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-plate" className="block text-base font-bold text-[#17231E]">
                رقم اللوحة
              </label>
              <input
                id="profile-plate"
                type="text"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="مثال: ش ر ق ١٢٣٤"
                className="w-full px-4 py-3 text-base font-bold rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
              />
            </div>
          </div>

          {hasProfileChanges && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveChanges}
              className="w-full min-h-[48px] px-5 py-3 rounded-[12px] bg-[#0B6B4C] text-white text-base font-extrabold cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ بيانات المركبة والاسم'}
            </button>
          )}
        </div>
      </div>

      {/* Documents (رخصة القيادة، البطاقة الشخصية) */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-[#0B6B4C]" />
          <span>المستندات الرسمية</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-extrabold text-[#17231E]">رخصة القيادة</span>
              {renderDocStatusLabel(activeCourier.documents?.licenseStatus)}
            </div>
            <label className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-white border border-[#DCE3DF] text-sm font-extrabold text-[#0B6B4C] flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F2F7F4]">
              <Upload className="w-4 h-4" />
              <span>
                {activeCourier.documents?.licenseImage ? 'تحديث صورة الرخصة' : 'رفع صورة الرخصة'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleDocumentUpload('license', e)}
                className="hidden"
              />
            </label>
          </div>

          <div className="p-4 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-extrabold text-[#17231E]">البطاقة الشخصية</span>
              {renderDocStatusLabel(activeCourier.documents?.nationalIdStatus)}
            </div>
            <label className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-white border border-[#DCE3DF] text-sm font-extrabold text-[#0B6B4C] flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F2F7F4]">
              <Upload className="w-4 h-4" />
              <span>
                {activeCourier.documents?.nationalIdImage
                  ? 'تحديث صورة البطاقة'
                  : 'رفع صورة البطاقة'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleDocumentUpload('nationalId', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Settings & Location Zone */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#0B6B4C]" />
          <span>الإعدادات والموقع</span>
        </h3>

        <label className="flex items-center justify-between gap-3 p-3.5 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8] cursor-pointer">
          <span className="text-base font-bold text-[#17231E]">تنبيه صوتي عند وصول طلب جديد</span>
          <input
            type="checkbox"
            checked={activeCourier.notificationSoundEnabled !== false}
            onChange={(e) =>
              onUpdateProfile({ notificationSoundEnabled: e.target.checked })
            }
            className="w-5 h-5 accent-[#0B6B4C]"
          />
        </label>

        <label className="flex items-center justify-between gap-3 p-3.5 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8] cursor-pointer">
          <span className="text-base font-bold text-[#17231E]">تفعيل البث المباشر لموقعي</span>
          <input
            type="checkbox"
            checked={isWatchingBrowserGps}
            onChange={onToggleRealGps}
            className="w-5 h-5 accent-[#0B6B4C]"
          />
        </label>

        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#5E6D66]">
            <MapPin className="w-4 h-4 text-[#0B6B4C]" />
            <span>منطقة التواجد الحالية في فاقوس</span>
          </div>
          <select
            aria-label="منطقة التواجد الحالية"
            value={activeCourier.currentZone || ''}
            onChange={(e) => {
              const found = FAQOUS_ZONES.find((z) => z.name === e.target.value);
              if (found) void onSelectZone(found);
            }}
            className="w-full px-4 py-3 text-base font-bold rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
          >
            {FAQOUS_ZONES.map((zone) => (
              <option key={zone.id} value={zone.name}>
                {zone.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ONE bottom primary CTA on Profile: تسجيل الخروج */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[54px] px-6 py-3.5 rounded-[14px] bg-[#B91C1C] hover:bg-[#991B1B] text-white text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <LogOut className="w-5 h-5" />
        <span>تسجيل الخروج</span>
      </button>
    </div>
  );
};
