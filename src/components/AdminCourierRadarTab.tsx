import React from 'react';
import {
  Bike,
  Navigation,
  Radio,
  CheckCircle2,
  X,
} from 'lucide-react';
import { DeliveryCourier, Order } from '../types';
import { useCourierRadar } from './radar/useCourierRadar';
import { RadarMapPanel } from './radar/RadarMapPanel';
import { RadarCourierCardsGrid } from './radar/RadarCourierCardsGrid';
import { RadarCourierModals } from './radar/RadarCourierModals';

interface AdminCourierRadarTabProps {
  couriers: DeliveryCourier[];
  orders: Order[];
  onOpenCourierPortal: (courierId: string) => void;
}

export const AdminCourierRadarTab: React.FC<AdminCourierRadarTabProps> = ({
  couriers,
  orders,
  onOpenCourierPortal,
}) => {
  const radar = useCourierRadar(couriers, orders);

  return (
    <div className="space-y-6">
      {/* Top Fleet Overview Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-[14px] p-4 sm:p-5 border border-sand">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-muted">إجمالي الكباتن</span>
            <div className="w-9 h-9 rounded-[14px] bg-paper text-ink flex items-center justify-center">
              <Bike className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-ink mt-2 tabular-nums">
            {couriers.length} مندوب
          </div>
          <div className="text-[13px] text-ink-muted mt-0.5">أسطول توصيل أوردرك فاقوس</div>
        </div>

        <div className="bg-white rounded-[14px] p-4 sm:p-5 border border-brand">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand">متاح للطلبات الآن</span>
            <div className="w-9 h-9 rounded-[14px] bg-brand-light text-brand flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-brand mt-2 tabular-nums">
            {radar.availableCount} كابتن
          </div>
          <div className="text-[13px] text-brand font-semibold mt-0.5">
            جاهزون لاستلام الطلبات فوراً
          </div>
        </div>

        <div className="bg-white rounded-[14px] p-4 sm:p-5 border border-sand">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-warning">في مهمة توصيل</span>
            <div className="w-9 h-9 rounded-[14px] bg-warning-light text-warning flex items-center justify-center">
              <Navigation className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-warning mt-2 tabular-nums">
            {radar.busyCount} كابتن
          </div>
          <div className="text-[13px] text-warning font-semibold mt-0.5">
            يتحركون نحو العملاء حالياً
          </div>
        </div>

        <div className="bg-ink rounded-[14px] p-4 sm:p-5 border border-sand text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-paper">رادار GPS المباشر</span>
            <div className="w-9 h-9 rounded-[14px] bg-brand/20 text-paper flex items-center justify-center">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white mt-2 tabular-nums">
            {radar.liveGpsCount} / {couriers.length}
          </div>
          <div className="text-[13px] text-ink-muted mt-0.5">يبثون مواقعهم لحظياً للإدارة</div>
        </div>
      </div>

      <RadarMapPanel
        couriers={couriers}
        selectedCourier={radar.selectedCourier}
        showInfoWindow={radar.showInfoWindow}
        setShowInfoWindow={radar.setShowInfoWindow}
        clickToRelocateMode={radar.clickToRelocateMode}
        setClickToRelocateMode={radar.setClickToRelocateMode}
        onSelectCourierId={radar.setSelectedCourierId}
        onOpenAddModal={() => radar.setShowAddModal(true)}
        onOpenCourierPortal={onOpenCourierPortal}
      />

      {radar.savedEmailToast && (
        <div className="p-3.5 rounded-[14px] bg-brand-light border border-brand text-xs font-bold text-brand flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
            <span>{radar.savedEmailToast}</span>
          </div>
          <button
            onClick={() => radar.setSavedEmailToast(null)}
            className="text-brand hover:text-brand p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <RadarCourierCardsGrid
        couriers={couriers}
        filteredCouriers={radar.filteredCouriers}
        selectedCourier={radar.selectedCourier}
        activeOrdersList={radar.activeOrdersList}
        statusFilter={radar.statusFilter}
        setStatusFilter={radar.setStatusFilter}
        searchQuery={radar.searchQuery}
        setSearchQuery={radar.setSearchQuery}
        copiedId={radar.copiedId}
        onSelectCourierId={radar.setSelectedCourierId}
        onOpenEditEmailModal={radar.handleOpenEditEmailModal}
        onOpenCourierPortal={onOpenCourierPortal}
        onCopyCourierUrl={radar.handleCopyCourierUrl}
      />

      <RadarCourierModals radar={radar} />
    </div>
  );
};
