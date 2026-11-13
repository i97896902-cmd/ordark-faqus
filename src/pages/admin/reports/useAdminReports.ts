import { useState, useMemo, useEffect } from 'react';
import {
  Order,
  Store as StoreType,
  DeliveryCourier,
} from '../../../types';
import { ORDER_STATUS_LABELS } from '../adminConstants';

export type ReportPeriod = 'today' | 'week' | 'month' | 'all';

export interface PeriodBucket {
  ordersCount: number;
  deliveredCount: number;
  activeCount: number;
  cancelledCount: number;
  subtotalSales: number;
  deliveryFees: number;
  totalCollected: number;
}

export interface RestaurantReportItem {
  id: string;
  name: string;
  category: string;
  logo?: string;
  address?: string;
  phone?: string;
  isOpen: boolean;
  deliveryFee: number;
  today: PeriodBucket;
  week: PeriodBucket;
  month: PeriodBucket;
  all: PeriodBucket;
  selected: PeriodBucket;
  periodOrders: Order[];
  allOrders: Order[];
}

export interface CourierReportItem {
  id: string;
  name: string;
  phone: string;
  zone: string;
  today: PeriodBucket;
  week: PeriodBucket;
  month: PeriodBucket;
  selected: PeriodBucket;
  recentOrders: Order[];
}

const emptyBucket = (): PeriodBucket => ({
  ordersCount: 0,
  deliveredCount: 0,
  activeCount: 0,
  cancelledCount: 0,
  subtotalSales: 0,
  deliveryFees: 0,
  totalCollected: 0,
});

function addOrderToBucket(bucket: PeriodBucket, order: Order) {
  bucket.ordersCount += 1;
  if (order.status === 'delivered') {
    bucket.deliveredCount += 1;
    const total = Number(order.total) || 0;
    const deliveryFee = Number(order.deliveryFee) || 0;
    const subtotal =
      typeof order.subtotal === 'number' && order.subtotal > 0
        ? order.subtotal
        : Math.max(0, total - deliveryFee);
    bucket.subtotalSales += subtotal;
    bucket.deliveryFees += deliveryFee;
    bucket.totalCollected += total;
  } else if (order.status === 'cancelled' || order.status === 'rejected') {
    bucket.cancelledCount += 1;
  } else {
    bucket.activeCount += 1;
  }
}

export function useAdminReports(
  orders: Order[],
  stores: StoreType[],
  couriers: DeliveryCourier[],
  onNotify: (message: string, type?: 'success' | 'error') => void,
  initialSelectedStoreId?: string | null
) {
  const [viewMode, setViewMode] = useState<'stores' | 'couriers'>('stores');
  const [period, setPeriod] = useState<ReportPeriod>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(
    initialSelectedStoreId || null
  );

  useEffect(() => {
    if (initialSelectedStoreId) {
      setViewMode('stores');
      setSelectedStoreId(initialSelectedStoreId);
    }
  }, [initialSelectedStoreId]);

  const timeCutoffs = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfWeek = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const startOfMonth = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return { startOfToday, startOfWeek, startOfMonth };
  }, []);

  const isWithinPeriod = (createdAt: string, targetPeriod: ReportPeriod): boolean => {
    if (targetPeriod === 'all') return true;
    const ts = new Date(createdAt).getTime();
    if (Number.isNaN(ts)) return false;
    if (targetPeriod === 'today') return ts >= timeCutoffs.startOfToday;
    if (targetPeriod === 'week') return ts >= timeCutoffs.startOfWeek;
    if (targetPeriod === 'month') return ts >= timeCutoffs.startOfMonth;
    return true;
  };

  const periodLabel =
    period === 'today'
      ? 'اليوم'
      : period === 'week'
      ? 'هذا الأسبوع'
      : period === 'month'
      ? 'هذا الشهر'
      : 'كل الأوقات';

  const summary = useMemo(() => {
    const selected = emptyBucket();
    orders.forEach((o) => {
      if (isWithinPeriod(o.createdAt, period)) {
        addOrderToBucket(selected, o);
      }
    });
    return selected;
  }, [orders, period, timeCutoffs]);

  const allRestaurantsData = useMemo(() => {
    const map = new Map<string, RestaurantReportItem>();

    stores.forEach((st) => {
      map.set(st.id, {
        id: st.id,
        name: st.name,
        category: st.categoryNameAr || st.category || 'مطعم',
        logo: st.logo || st.coverImage,
        address: st.address,
        phone: st.phone,
        isOpen: st.isOpen,
        deliveryFee: st.deliveryFee || 15,
        today: emptyBucket(),
        week: emptyBucket(),
        month: emptyBucket(),
        all: emptyBucket(),
        selected: emptyBucket(),
        periodOrders: [],
        allOrders: [],
      });
    });

    orders.forEach((o) => {
      const key = o.storeId || o.storeName || 'unknown-store';
      let entry = map.get(key);
      if (!entry) {
        const existingByName = Array.from(map.values()).find(
          (item) => item.name === o.storeName
        );
        if (existingByName) {
          entry = existingByName;
        } else {
          entry = {
            id: key,
            name: o.storeName || 'متجر أوردرك',
            category: 'مطعم',
            isOpen: true,
            deliveryFee: o.deliveryFee || 15,
            today: emptyBucket(),
            week: emptyBucket(),
            month: emptyBucket(),
            all: emptyBucket(),
            selected: emptyBucket(),
            periodOrders: [],
            allOrders: [],
          };
          map.set(key, entry);
        }
      }

      const ts = new Date(o.createdAt).getTime();
      addOrderToBucket(entry.all, o);
      entry.allOrders.push(o);

      if (!Number.isNaN(ts)) {
        if (ts >= timeCutoffs.startOfToday) addOrderToBucket(entry.today, o);
        if (ts >= timeCutoffs.startOfWeek) addOrderToBucket(entry.week, o);
        if (ts >= timeCutoffs.startOfMonth) addOrderToBucket(entry.month, o);
      }
      if (isWithinPeriod(o.createdAt, period)) {
        addOrderToBucket(entry.selected, o);
        entry.periodOrders.push(o);
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.selected.totalCollected !== a.selected.totalCollected) {
        return b.selected.totalCollected - a.selected.totalCollected;
      }
      return b.month.totalCollected - a.month.totalCollected;
    });
  }, [stores, orders, period, timeCutoffs]);

  const restaurantSalesList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRestaurantsData;
    return allRestaurantsData.filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        st.category.toLowerCase().includes(q)
    );
  }, [allRestaurantsData, searchQuery]);

  const selectedRestaurant = useMemo(() => {
    if (!selectedStoreId) return null;
    return allRestaurantsData.find((st) => st.id === selectedStoreId) || null;
  }, [allRestaurantsData, selectedStoreId]);

  const selectedRestaurantTopItems = useMemo(() => {
    if (!selectedRestaurant) return [];
    const itemMap = new Map<
      string,
      {
        name: string;
        quantitySold: number;
        unitPrice: number;
        totalRevenue: number;
        ordersCount: number;
      }
    >();

    selectedRestaurant.periodOrders.forEach((ord) => {
      if (ord.status === 'cancelled' || ord.status === 'rejected') return;
      (ord.items || []).forEach((it) => {
        const itemName = it.productName || it.product?.name || 'صنف من المتجر';
        const qty = Number(it.quantity) || 1;
        const unit = Number(it.unitPrice) || Number(it.product?.price) || 0;
        const lineTotal = Number(it.totalPrice) || unit * qty;

        const existing = itemMap.get(itemName);
        if (existing) {
          existing.quantitySold += qty;
          existing.totalRevenue += lineTotal;
          existing.ordersCount += 1;
        } else {
          itemMap.set(itemName, {
            name: itemName,
            quantitySold: qty,
            unitPrice: unit,
            totalRevenue: lineTotal,
            ordersCount: 1,
          });
        }
      });
    });

    return Array.from(itemMap.values()).sort(
      (a, b) => b.totalRevenue - a.totalRevenue
    );
  }, [selectedRestaurant]);

  const courierSalesList = useMemo(() => {
    const map = new Map<string, CourierReportItem>();

    couriers.forEach((c) => {
      map.set(c.id, {
        id: c.id,
        name: c.name,
        phone: c.phone,
        zone: c.currentZone || 'فاقوس',
        today: emptyBucket(),
        week: emptyBucket(),
        month: emptyBucket(),
        selected: emptyBucket(),
        recentOrders: [],
      });
    });

    orders.forEach((o) => {
      if (!o.courierId && !o.courierName) return;
      const key = o.courierId || o.courierName || 'unknown-courier';
      let entry = map.get(key);
      if (!entry) {
        const existingByName = Array.from(map.values()).find(
          (item) => o.courierName && item.name === o.courierName
        );
        if (existingByName) {
          entry = existingByName;
        } else {
          entry = {
            id: key,
            name: o.courierName || 'كابتن توصيل',
            phone: o.courierPhone || '—',
            zone: 'فاقوس',
            today: emptyBucket(),
            week: emptyBucket(),
            month: emptyBucket(),
            selected: emptyBucket(),
            recentOrders: [],
          };
          map.set(key, entry);
        }
      }

      const ts = new Date(o.createdAt).getTime();
      if (!Number.isNaN(ts)) {
        if (ts >= timeCutoffs.startOfToday) addOrderToBucket(entry.today, o);
        if (ts >= timeCutoffs.startOfWeek) addOrderToBucket(entry.week, o);
        if (ts >= timeCutoffs.startOfMonth) addOrderToBucket(entry.month, o);
      }
      if (isWithinPeriod(o.createdAt, period)) {
        addOrderToBucket(entry.selected, o);
        entry.recentOrders.push(o);
      }
    });

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          c.zone.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (b.selected.totalCollected !== a.selected.totalCollected) {
          return b.selected.totalCollected - a.selected.totalCollected;
        }
        return b.month.totalCollected - a.month.totalCollected;
      });
  }, [couriers, orders, period, timeCutoffs, searchQuery]);

  const downloadCsv = (
    filename: string,
    headers: string[],
    rows: (string | number)[][]
  ) => {
    const escapeCsv = (val: string | number | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        headers.map(escapeCsv).join(','),
        ...rows.map((r) => r.map(escapeCsv).join(',')),
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSingleStoreCsv = () => {
    if (!selectedRestaurant) return;
    const headers = [
      'رقم الطلب',
      'التاريخ والوقت',
      'اسم العميل',
      'هاتف العميل',
      'الأصناف',
      'المندوب',
      'صافي حساب المطعم (ج.م)',
      'رسوم التوصيل (ج.م)',
      'الإجمالي المحصل (ج.م)',
      'الحالة',
    ];
    const rows = selectedRestaurant.periodOrders.map((ord) => {
      const itemsSummary = (ord.items || [])
        .map((i) => `${i.quantity}× ${i.productName || i.product?.name || 'صنف'}`)
        .join(' + ');
      const subtotal =
        ord.subtotal || Math.max(0, (ord.total || 0) - (ord.deliveryFee || 0));
      return [
        ord.orderNumber,
        new Date(ord.createdAt).toLocaleString('ar-EG'),
        ord.customerName,
        ord.customerPhone,
        itemsSummary,
        ord.courierName || 'غير معين',
        subtotal,
        ord.deliveryFee || 0,
        ord.total || 0,
        ORDER_STATUS_LABELS[ord.status],
      ];
    });
    downloadCsv(`report-${selectedRestaurant.name}-${period}.csv`, headers, rows);
    onNotify(`تم تصدير تقرير مطعم «${selectedRestaurant.name}»`, 'success');
  };

  const handleExportSummaryCsv = () => {
    if (viewMode === 'stores') {
      const headers = [
        'المطعم',
        'طلبات اليوم',
        'مبيعات اليوم (ج.م)',
        'طلبات الأسبوع',
        'مبيعات الأسبوع (ج.م)',
        'طلبات الشهر',
        'مبيعات الشهر (ج.م)',
        `صافي الوجبات (${periodLabel})`,
        `إجمالي التحصيل (${periodLabel})`,
      ];
      const rows = restaurantSalesList.map((st) => [
        st.name,
        st.today.deliveredCount,
        st.today.totalCollected,
        st.week.deliveredCount,
        st.week.totalCollected,
        st.month.deliveredCount,
        st.month.totalCollected,
        st.selected.subtotalSales,
        st.selected.totalCollected,
      ]);
      downloadCsv(`stores-sales-${period}.csv`, headers, rows);
      onNotify('تم تحميل ملف مبيعات المطاعم', 'success');
    } else {
      const headers = [
        'المندوب',
        'الهاتف',
        'توصيلات اليوم',
        'تحصيل اليوم (ج.م)',
        'توصيلات الأسبوع',
        'تحصيل الأسبوع (ج.م)',
        'توصيلات الشهر',
        'تحصيل الشهر (ج.م)',
        `أجر توصيل المندوب (${periodLabel})`,
        `صافي توريد المطاعم (${periodLabel})`,
        `إجمالي الكاش المحصل (${periodLabel})`,
      ];
      const rows = courierSalesList.map((c) => [
        c.name,
        c.phone,
        c.today.deliveredCount,
        c.today.totalCollected,
        c.week.deliveredCount,
        c.week.totalCollected,
        c.month.deliveredCount,
        c.month.totalCollected,
        c.selected.deliveryFees,
        c.selected.subtotalSales,
        c.selected.totalCollected,
      ]);
      downloadCsv(`couriers-sales-${period}.csv`, headers, rows);
      onNotify('تم تحميل ملف مبيعات المناديب', 'success');
    }
  };

  return {
    viewMode,
    setViewMode,
    period,
    setPeriod,
    searchQuery,
    setSearchQuery,
    selectedStoreId,
    setSelectedStoreId,
    periodLabel,
    summary,
    allRestaurantsData,
    restaurantSalesList,
    selectedRestaurant,
    selectedRestaurantTopItems,
    courierSalesList,
    handleExportSingleStoreCsv,
    handleExportSummaryCsv,
  };
}
