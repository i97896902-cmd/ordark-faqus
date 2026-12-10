import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  Download,
  MapPin,
  Phone,
  ShoppingBag,
  Trash2,
  X,
  Lock,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Wallet,
  ExternalLink,
} from 'lucide-react';
import { CustomerProfileRecord, Order } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  eraseCustomerProfileData,
  mergeCustomerProfiles,
  normalizeCustomerPhone,
  readErasedCustomerRegistry,
  subscribeAdminCustomerProfiles,
} from '../../services/customerProfileService';
import { normalizeArabicSearch } from '../../utils/productSearch';
import { exportCustomersToExcelCsv, formatArabicOrderDate } from '../../utils/excelExport';
import { CustomerMiniMap } from '../../components/CustomerMiniMap';
import { ORDER_STATUS_LABELS, recordAdminActivity } from './adminConstants';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface CustomersTabProps {
  orders: Order[];
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
  onInspectOrder?: (orderId: string) => void;
}

export const CustomersTab: React.FC<CustomersTabProps> = ({
  orders,
  actorName,
  onNotify,
  onActivityLogged,
  onInspectOrder,
}) => {
  const { isAdmin } = useAuth();
  const [storedProfiles, setStoredProfiles] = useState<CustomerProfileRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [confirmEraseOpen, setConfirmEraseOpen] = useState(false);
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = subscribeAdminCustomerProfiles((list) => {
      setStoredProfiles(list);
    });
    return () => unsub();
  }, [isAdmin]);

  const customers = useMemo(() => {
    if (!isAdmin) return [];
    const erasedReg = readErasedCustomerRegistry();
    return mergeCustomerProfiles(storedProfiles, orders, erasedReg);
  }, [isAdmin, storedProfiles, orders]);

  const filteredCustomers = useMemo(() => {
    const rawQ = searchQuery.trim();
    if (!rawQ) return customers;
    const normQ = normalizeArabicSearch(rawQ);
    const digitsQ = normalizeCustomerPhone(rawQ);

    return customers.filter((c) => {
      const nameMatch = normalizeArabicSearch(c.name).includes(normQ);
      const addrMatch = normalizeArabicSearch(c.address).includes(normQ);
      const phoneMatch = digitsQ ? c.phone.includes(digitsQ) : c.phone.includes(rawQ);
      return nameMatch || addrMatch || phoneMatch;
    });
  }, [customers, searchQuery]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.phone === selectedPhone) || null,
    [customers, selectedPhone]
  );

  const selectedCustomerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    const erasedReg = readErasedCustomerRegistry();
    const erasedAt = erasedReg[selectedCustomer.phone];

    return orders
      .filter((o) => {
        if (normalizeCustomerPhone(o.customerPhone || '') !== selectedCustomer.phone) {
          return false;
        }
        if (erasedAt && new Date(o.createdAt).getTime() <= new Date(erasedAt).getTime()) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, selectedCustomer]);

  const modalRef = useDialogAccessibility(Boolean(selectedCustomer), () => {
    if (!erasing) {
      setSelectedPhone(null);
      setConfirmEraseOpen(false);
    }
  });

  const stats = useMemo(() => {
    const totalCustomers = customers.length;
    const withGpsCount = customers.filter((c) => Boolean(c.gpsLocation?.consentGranted)).length;
    const totalRevenue = customers.reduce((sum, c) => sum + (Number(c.totalSpent) || 0), 0);
    return {
      totalCustomers,
      withGpsCount,
      totalRevenue: Math.round(totalRevenue),
    };
  }, [customers]);

  const handleExportExcel = () => {
    if (customers.length === 0) {
      onNotify('لا توجد بيانات عملاء لتصديرها حالياً', 'error');
      return;
    }
    exportCustomersToExcelCsv(customers);
    recordAdminActivity('تصدير شيت Excel للعملاء', `${customers.length} عميل`, actorName);
    onActivityLogged();
    onNotify(`تم تنزيل ملف Excel متوافق مع العربية لـ ${customers.length} عميل`, 'success');
  };

  const handleConfirmEraseCustomer = async () => {
    if (!selectedCustomer || erasing) return;
    setErasing(true);
    try {
      const targetPhone = selectedCustomer.phone;
      const targetName = selectedCustomer.name;
      const res = await eraseCustomerProfileData(targetPhone, orders);
      setStoredProfiles((prev) => prev.filter((p) => p.phone !== targetPhone));
      recordAdminActivity(
        'مسح بيانات عميل (خصوصية)',
        `${targetName} (${targetPhone})`,
        actorName
      );
      onActivityLogged();
      onNotify(
        `تم مسح بيانات العميل "${targetName}" وإخفاء هويته من ${res.anonymizedOrdersCount} طلب.`,
        'success'
      );
      setConfirmEraseOpen(false);
      setSelectedPhone(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر مسح بيانات العميل';
      onNotify(msg, 'error');
    } finally {
      setErasing(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-[18px] border border-[#E6EBE8] p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-[12px] bg-[#FDF0F1] text-[#C82333] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-[18px] font-bold text-[#17231E]">
          قسم العملاء مخصص للأدمن فقط
        </h2>
        <p className="text-[14px] text-[#6C7C74]">
          تخضع بيانات العملاء وإحداثيات التوصيل لقيود الخصوصية ولا يمكن عرضها إلا بحساب إدارة معتمد.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold text-[#6C7C74]">إجمالي العملاء المسجلين</div>
            <div className="text-[26px] font-extrabold text-[#17231E] font-mono tabular-nums mt-0.5">
              {stats.totalCustomers}
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold text-[#6C7C74]">عملاء بموقع GPS موثّق</div>
            <div className="text-[26px] font-extrabold text-[#0B6B4C] font-mono tabular-nums mt-0.5">
              {stats.withGpsCount}
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold text-[#6C7C74]">إجمالي مدفوعات العملاء</div>
            <div className="text-[24px] font-extrabold text-[#17231E] font-mono tabular-nums mt-0.5">
              {stats.totalRevenue.toLocaleString('ar-EG')}{' '}
              <span className="text-[14px] font-sans font-bold text-[#6C7C74]">ج.م</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search + Excel Export Toolbar */}
      <div className="bg-white rounded-[18px] border border-[#E6EBE8] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6C7C74] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم العميل أو رقم الموبايل أو العنوان..."
            className="w-full ps-10 pe-4 min-h-[44px] rounded-[10px] border border-[#E6EBE8] bg-[#F8FAF9] focus:bg-white focus:border-[#0B6B4C] text-[15px] text-[#17231E] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[#0B6B4C] hover:bg-[#08543B] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>تصدير Excel ({customers.length})</span>
        </button>
      </div>

      {/* Customers Table (Desktop) + Cards (Mobile) */}
      <div className="bg-white rounded-[18px] border border-[#E6EBE8] overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-10 h-10 text-[#9CA8A2] mx-auto" />
            <div className="text-[16px] font-bold text-[#17231E]">
              {customers.length === 0
                ? 'لا توجد بروفايلات عملاء مسجلة بعد'
                : 'لا توجد نتائج مطابقة للبحث'}
            </div>
            <p className="text-[13px] text-[#6C7C74]">
              {customers.length === 0
                ? 'سيتم إنشاء وتحديث بروفايل لكل عميل تلقائياً برقم الموبايل بمجرد وصول أول طلب.'
                : 'جرّب البحث باسم آخر أو بجزء من رقم الموبايل.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-[#F8FAF9] border-b border-[#E6EBE8] text-[12.5px] font-extrabold text-[#4A5A52]">
                    <th className="py-3.5 px-4 text-start">الاسم</th>
                    <th className="py-3.5 px-4 text-start">الموبايل</th>
                    <th className="py-3.5 px-4 text-start">العنوان</th>
                    <th className="py-3.5 px-4 text-center">عدد الطلبات</th>
                    <th className="py-3.5 px-4 text-center">إجمالي المدفوع</th>
                    <th className="py-3.5 px-4 text-start">آخر طلب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {filteredCustomers.map((customer) => (
                    <tr
                      key={customer.phone}
                      onClick={() => {
                        setSelectedPhone(customer.phone);
                        setConfirmEraseOpen(false);
                      }}
                      className="hover:bg-[#F3F8F5] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-[#E8F5EF] text-[#0B6B4C] font-extrabold text-[14px] flex items-center justify-center shrink-0">
                            {customer.name.trim().charAt(0) || 'ع'}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-[#17231E] truncate max-w-[170px]">
                              {customer.name}
                            </div>
                            {customer.gpsLocation?.consentGranted && (
                              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B6B4C]">
                                <MapPin className="w-3 h-3" />
                                <span>GPS موثّق</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[13.5px] font-bold text-[#17231E]" dir="ltr">
                        {customer.phone}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#4A5A52] max-w-[240px]">
                        <div className="truncate" title={customer.address}>
                          {customer.address}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-md bg-[#E8F5EF] text-[#0B6B4C] font-mono font-extrabold text-[13px]">
                          {customer.ordersCount}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-extrabold text-[14px] text-[#17231E]">
                        {Math.round(customer.totalSpent).toLocaleString('ar-EG')}{' '}
                        <span className="font-sans text-[12px] text-[#6C7C74]">ج.م</span>
                      </td>
                      <td className="py-3.5 px-4 text-[12.5px] text-[#6C7C74] whitespace-nowrap">
                        {formatArabicOrderDate(customer.lastOrderAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#EEF2F0]">
              {filteredCustomers.map((customer) => (
                <button
                  key={customer.phone}
                  type="button"
                  onClick={() => {
                    setSelectedPhone(customer.phone);
                    setConfirmEraseOpen(false);
                  }}
                  className="w-full text-start p-4 hover:bg-[#F3F8F5] transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-[15px] text-[#17231E] truncate">
                      {customer.name}
                    </div>
                    <span dir="ltr" className="font-mono text-[13px] font-bold text-[#0B6B4C]">
                      {customer.phone}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#4A5A52] truncate flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#6C7C74] shrink-0" />
                    <span className="truncate">{customer.address}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12.5px] pt-1">
                    <span className="text-[#0B6B4C] font-bold">
                      {customer.ordersCount} طلب • {Math.round(customer.totalSpent)} ج.م
                    </span>
                    <span className="text-[#6C7C74]">
                      {formatArabicOrderDate(customer.lastOrderAt)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Customer Full Profile Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            if (!erasing) {
              setSelectedPhone(null);
              setConfirmEraseOpen(false);
            }
          }}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-profile-modal-title"
            className="w-full sm:max-w-2xl bg-white rounded-t-[20px] sm:rounded-[20px] border border-[#E6EBE8] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#E6EBE8] flex items-center justify-between gap-3 bg-[#F8FAF9]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#0B6B4C] text-white font-extrabold text-[17px] flex items-center justify-center shrink-0">
                  {selectedCustomer.name.trim().charAt(0) || 'ع'}
                </div>
                <div className="min-w-0">
                  <h2
                    id="customer-profile-modal-title"
                    className="text-[17px] font-extrabold text-[#17231E] truncate"
                  >
                    {selectedCustomer.name}
                  </h2>
                  <div className="flex items-center flex-wrap gap-2 mt-0.5">
                    <a
                      href={`tel:${selectedCustomer.phone}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 text-[13px] font-mono font-bold text-[#0B6B4C] hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{selectedCustomer.phone}</span>
                    </a>
                    {selectedCustomer.locationConsentGranted && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#0B6B4C] bg-[#E8F5EF] px-2 py-0.5 rounded-md">
                        <ShieldCheck className="w-3 h-3" />
                        <span>موافقة GPS صريحة</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedPhone(null);
                  setConfirmEraseOpen(false);
                }}
                aria-label="إغلاق بروفايل العميل"
                className="w-9 h-9 rounded-[10px] border border-[#E6EBE8] bg-white text-[#4A5A52] hover:text-[#17231E] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Stats Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8]">
                  <div className="text-[11.5px] font-bold text-[#6C7C74]">عدد الطلبات</div>
                  <div className="text-[20px] font-extrabold font-mono text-[#0B6B4C] mt-0.5">
                    {selectedCustomer.ordersCount}
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8]">
                  <div className="text-[11.5px] font-bold text-[#6C7C74]">إجمالي المدفوع</div>
                  <div className="text-[18px] font-extrabold font-mono text-[#17231E] mt-0.5">
                    {Math.round(selectedCustomer.totalSpent)} ج.م
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8]">
                  <div className="text-[11.5px] font-bold text-[#6C7C74]">آخر طلب</div>
                  <div className="text-[12px] font-bold text-[#17231E] mt-1 leading-snug">
                    {formatArabicOrderDate(selectedCustomer.lastOrderAt)}
                  </div>
                </div>
              </div>

              {/* Address & Mini-Map */}
              <div className="space-y-2">
                <div className="text-[13px] font-extrabold text-[#17231E] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#0B6B4C]" />
                  <span>العنوان وموقع التوصيل</span>
                </div>
                <div className="p-3 rounded-[10px] bg-[#F8FAF9] border border-[#E6EBE8] text-[13.5px] text-[#17231E]">
                  {selectedCustomer.address}
                </div>
                <CustomerMiniMap
                  gpsLocation={selectedCustomer.gpsLocation}
                  address={selectedCustomer.address}
                  customerName={selectedCustomer.name}
                />
              </div>

              {/* Customer Orders History */}
              <div className="space-y-2.5">
                <div className="text-[13px] font-extrabold text-[#17231E] flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-[#0B6B4C]" />
                  <span>سجل طلبات العميل ({selectedCustomerOrders.length})</span>
                </div>

                {selectedCustomerOrders.length === 0 ? (
                  <div className="p-4 rounded-[12px] border border-[#E6EBE8] text-[13px] text-[#6C7C74] text-center">
                    لا توجد تفاصيل طلبات حديثة في السجل الحالي.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedCustomerOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3.5 rounded-[12px] border border-[#E6EBE8] bg-white space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-extrabold text-[#17231E]">
                              #{ord.orderNumber}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#E8F5EF] text-[#0B6B4C] text-[11.5px] font-bold">
                              {ORDER_STATUS_LABELS[ord.status] || ord.status}
                            </span>
                          </div>
                          <div className="font-mono text-[14px] font-extrabold text-[#17231E]">
                            {ord.total} ج.م
                          </div>
                        </div>

                        <div className="text-[12.5px] font-bold text-[#4A5A52]">
                          {ord.storeName}
                        </div>
                        <div className="text-[12px] text-[#6C7C74]">
                          {ord.items
                            .map((i) => `${i.quantity}× ${i.productName}`)
                            .join(' • ')}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11.5px] text-[#6C7C74]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatArabicOrderDate(ord.createdAt)}
                          </span>
                          {onInspectOrder && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPhone(null);
                                onInspectOrder(ord.id);
                              }}
                              className="inline-flex items-center gap-1 text-[#0B6B4C] font-bold hover:underline cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>عرض الطلب</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Privacy / Data Erasure Section */}
              <div className="rounded-[12px] border border-[#F5C2C7] bg-[#FDF0F1]/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-[#C82333]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>خصوصية العميل ومسح البيانات</span>
                </div>
                <p className="text-[12.5px] text-[#4A5A52] leading-relaxed">
                  يمسح هذا الإجراء ملف العميل وإحداثيات GPS واسمه ورقم موبايله وعنوانه من الطلبات، مع الإبقاء على القيم المالية للطلبات لحسابات المتاجر.
                </p>

                {!confirmEraseOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmEraseOpen(true)}
                    className="min-h-[40px] px-3.5 py-2 rounded-[8px] bg-white hover:bg-[#FDF0F1] text-[#C82333] border border-[#F5C2C7] text-[13px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>مسح بيانات العميل</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={erasing}
                      onClick={handleConfirmEraseCustomer}
                      className="min-h-[40px] px-4 py-2 rounded-[8px] bg-[#C82333] hover:bg-[#A71D2A] text-white text-[13px] font-bold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{erasing ? 'جارٍ المسح...' : 'تأكيد المسح النهائي'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={erasing}
                      onClick={() => setConfirmEraseOpen(false)}
                      className="min-h-[40px] px-3.5 py-2 rounded-[8px] bg-white border border-[#E6EBE8] text-[#4A5A52] text-[13px] font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
