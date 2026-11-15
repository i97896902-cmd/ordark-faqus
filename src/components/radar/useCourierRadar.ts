import React, { useState } from 'react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';
import {
  FAQOUS_ZONES,
  saveCourier,
} from '../../services/courierService';

export function useCourierRadar(couriers: DeliveryCourier[], orders: Order[]) {
  const [selectedCourierId, setSelectedCourierId] = useState<string>(
    couriers[0]?.id || 'courier-1'
  );
  const [showInfoWindow, setShowInfoWindow] = useState<boolean>(true);
  const [clickToRelocateMode, setClickToRelocateMode] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'all' | CourierStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newVehicleType, setNewVehicleType] = useState<
    'motorcycle' | 'scooter' | 'bicycle' | 'car'
  >('motorcycle');
  const [newVehicleDesc, setNewVehicleDesc] = useState('موتوسيكل هوجان 250');
  const [newPlateNumber, setNewPlateNumber] = useState('');
  const [newZoneId, setNewZoneId] = useState(FAQOUS_ZONES[0]?.id || 'zone-station');
  const [isSavingCourier, setIsSavingCourier] = useState(false);

  const [editingCourier, setEditingCourier] = useState<DeliveryCourier | null>(null);
  const [editEmailInput, setEditEmailInput] = useState('');
  const [editNameInput, setEditNameInput] = useState('');
  const [editPhoneInput, setEditPhoneInput] = useState('');
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
  const [savedEmailToast, setSavedEmailToast] = useState<string | null>(null);

  const selectedCourier =
    couriers.find((c) => c.id === selectedCourierId) || couriers[0] || null;

  const activeOrdersList = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled' && o.status !== 'rejected'
  );

  const filteredCouriers = couriers.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        Boolean(c.email && c.email.toLowerCase().includes(q)) ||
        c.code.toLowerCase().includes(q) ||
        c.currentZone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const availableCount = couriers.filter((c) => c.status === 'available').length;
  const busyCount = couriers.filter((c) => c.status === 'busy').length;
  const liveGpsCount = couriers.filter((c) => c.isLiveGpsActive).length;

  const handleCreateCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    setIsSavingCourier(true);

    try {
      const zone = FAQOUS_ZONES.find((z) => z.id === newZoneId) ?? FAQOUS_ZONES[0];
      const nextIndex = couriers.length + 101;
      const emailPrefix =
        cleanEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'جديد';
      const resolvedName = newName.trim()
        ? newName.trim().startsWith('كابتن')
          ? newName.trim()
          : `كابتن ${newName.trim()}`
        : `كابتن ${emailPrefix}`;
      const courierObj: DeliveryCourier = {
        id: `courier-${Date.now()}`,
        code: newCode.trim() || `CAP-${nextIndex}`,
        name: resolvedName,
        phone: newPhone.trim() || '01000000000',
        email: cleanEmail,
        vehicleType: newVehicleType,
        vehicleDescription: newVehicleDesc.trim() || 'موتوسيكل توصيل سريع',
        plateNumber: newPlateNumber.trim() || undefined,
        status: 'available',
        currentZone: zone ? zone.name : 'وسط البلد - فاقوس',
        latitude: zone ? zone.latitude : 30.7302,
        longitude: zone ? zone.longitude : 31.7975,
        speedKmh: 0,
        accuracyMeters: 8,
        isLiveGpsActive: true,
        completedDeliveriesCount: 0,
        totalEarnings: 0,
        rating: 5.0,
        lastLocationUpdate: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      await saveCourier(courierObj);
      setSelectedCourierId(courierObj.id);
      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setNewCode('');
      setNewPlateNumber('');
    } finally {
      setIsSavingCourier(false);
    }
  };

  const handleOpenEditEmailModal = (courier: DeliveryCourier) => {
    setEditingCourier(courier);
    setEditEmailInput(courier.email || '');
    setEditNameInput(courier.name);
    setEditPhoneInput(courier.phone);
  };

  const handleSaveCourierEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourier) return;
    setIsUpdatingEmail(true);
    try {
      const cleanEmail = editEmailInput.trim().toLowerCase();
      const updatedCourier: DeliveryCourier = {
        ...editingCourier,
        name: editNameInput.trim() || editingCourier.name,
        phone: editPhoneInput.trim() || editingCourier.phone,
        email: cleanEmail || undefined,
      };
      await saveCourier(updatedCourier);
      setSavedEmailToast(
        cleanEmail
          ? `تم ربط إيميل Google (${cleanEmail}) بصفحة ${updatedCourier.name} بنجاح ✓`
          : `تم تحديث بيانات ${updatedCourier.name} بنجاح ✓`
      );
      setTimeout(() => setSavedEmailToast(null), 4000);
      setEditingCourier(null);
    } finally {
      setIsUpdatingEmail(false);
    }
  };

  const handleCopyCourierUrl = (courierId: string) => {
    const url = `${window.location.origin}${window.location.pathname}?page=courier_portal&courierId=${courierId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(courierId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return {
    selectedCourierId,
    setSelectedCourierId,
    showInfoWindow,
    setShowInfoWindow,
    clickToRelocateMode,
    setClickToRelocateMode,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    copiedId,
    showAddModal,
    setShowAddModal,
    newName,
    setNewName,
    newPhone,
    setNewPhone,
    newEmail,
    setNewEmail,
    newCode,
    setNewCode,
    newVehicleType,
    setNewVehicleType,
    newVehicleDesc,
    setNewVehicleDesc,
    newPlateNumber,
    setNewPlateNumber,
    newZoneId,
    setNewZoneId,
    isSavingCourier,
    editingCourier,
    setEditingCourier,
    editEmailInput,
    setEditEmailInput,
    editNameInput,
    setEditNameInput,
    editPhoneInput,
    setEditPhoneInput,
    isUpdatingEmail,
    savedEmailToast,
    setSavedEmailToast,
    selectedCourier,
    activeOrdersList,
    filteredCouriers,
    availableCount,
    busyCount,
    liveGpsCount,
    handleCreateCourier,
    handleOpenEditEmailModal,
    handleSaveCourierEmail,
    handleCopyCourierUrl,
  };
}
