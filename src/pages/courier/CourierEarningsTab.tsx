import React, { useState } from 'react';
import { Banknote, Calendar, CheckCircle2, Receipt, Wallet } from 'lucide-react';
import { DeliveryCourier, Order } from '../../types';
import { CourierFinancialSummary } from '../../utils/geofence';

interface CourierEarningsTabProps {
  activeCourier: DeliveryCourier;
  financialSummary: CourierFinancialSummary;
  completedOrders: Order[];
  onSettleCash: (amount: number, note?: string) => Promise<void>;
}

export const CourierEarningsTab: React.FC<CourierEarningsTabProps> = ({
  activeCourier,
  financialSummary,
  completedOrders,
  onSettleCash,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [settling, setSettling] = useState(false);
  const [note, setNote] = useState('توريد كاش للإدارة');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirmSettle = async () => {
    setErrorMsg(null);
    setSettling(true);
    try {
      await onSettleCash(financialSummary.cashInHand, note);
      setConfirmOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل التوريد');
    } finally {
      setSettling(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Today & Week Earnings */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] space-y-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#5E6D66]">
            <Wallet className="w-4 h-4 text-[#0B6B4C]" />
            <span>أرباح النهاردة</span>
          </div>
          <div className="text-2xl font-extrabold text-[#17231E]">
            {financialSummary.todayEarnings} ج.م
          </div>
          <div className="text-xs font-bold text-[#5E6D66]">
            {financialSummary.todayCount} طلب مخلّص
          </div>
        </div>

        <div className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] space-y-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#5E6D66]">
            <Calendar className="w-4 h-4 text-[#0B6B4C]" />
            <span>أرباح الأسبوع</span>
          </div>
          <div className="text-2xl font-extrabold text-[#17231E]">
            {financialSummary.weekEarnings} ج.م
          </div>
          <div className="text-xs font-bold text-[#5E6D66]">
            {financialSummary.weekCount} طلب في آخر ٧ أيام
          </div>
        </div>
      </div>

      {/* Cash in Hand vs Due to App */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
          <Banknote className="w-5 h-5 text-[#0B6B4C]" />
          <span>حساب الكاش والمستحقات</span>
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-[14px] bg-[#FFF8EB] border border-[#F5DDA8]">
            <div className="text-sm font-bold text-[#855A10]">كاش في إيدك دلوقتي</div>
            <div className="text-2xl font-extrabold text-[#92400E] mt-1">
              {financialSummary.cashInHand} ج.م
            </div>
          </div>

          <div className="p-4 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8]">
            <div className="text-sm font-bold text-[#5E6D66]">اللي للتطبيق</div>
            <div className="text-2xl font-extrabold text-[#17231E] mt-1">
              {financialSummary.dueToApp} ج.م
            </div>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#E8F5EF] border border-[#B7DEC9]">
            <div className="text-xs font-bold text-[#0B6B4C]">إجمالي أرباحك من التوصيل</div>
            <div className="text-lg font-extrabold text-[#0B6B4C] mt-0.5">
              {financialSummary.totalCourierEarnings} ج.م
            </div>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8]">
            <div className="text-xs font-bold text-[#5E6D66]">تم توريده سابقاً</div>
            <div className="text-lg font-extrabold text-[#17231E] mt-0.5">
              {financialSummary.settledCashAmount} ج.م
            </div>
          </div>
        </div>

        {/* ONE primary button: توريد الكاش */}
        <button
          type="button"
          disabled={financialSummary.cashInHand <= 0}
          onClick={() => {
            setErrorMsg(null);
            setConfirmOpen(true);
          }}
          className="w-full min-h-[54px] px-6 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed text-white text-lg font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>
            {financialSummary.cashInHand > 0
              ? `توريد الكاش (${financialSummary.cashInHand} ج.م)`
              : 'مفيش كاش مطلوب توريده حالياً'}
          </span>
        </button>
      </div>

      {/* Settlement Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-[20px] p-6 space-y-4 shadow-xl">
            <h4 className="text-xl font-extrabold text-[#17231E]">تأكيد توريد الكاش</h4>
            <p className="text-base text-[#5E6D66]">
              سيتم تسجيل تسليم مبلغ{' '}
              <strong className="text-[#0B6B4C]">{financialSummary.cashInHand} ج.م</strong>{' '}
              وتصفير رصيد الكاش اللي في إيدك.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="settlement-note" className="block text-sm font-bold text-[#17231E]">
                ملاحظة التوريد
              </label>
              <input
                id="settlement-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-4 py-3 text-base rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
              />
            </div>

            {errorMsg && (
              <div className="text-sm font-bold text-[#B91C1C]">{errorMsg}</div>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={settling}
                onClick={handleConfirmSettle}
                className="flex-1 min-h-[48px] px-4 py-3 rounded-[12px] bg-[#0B6B4C] text-white text-base font-extrabold cursor-pointer"
              >
                {settling ? 'جاري التسجيل...' : 'تأكيد التسليم'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] px-4 py-3 rounded-[12px] bg-[#F1F4F2] text-[#17231E] text-base font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Cash Settlements Log */}
      {(activeCourier.cashSettlements?.length || 0) > 0 && (
        <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-3">
          <h3 className="text-base font-extrabold text-[#17231E]">سجل توريدات الكاش</h3>
          <div className="divide-y divide-[#F0F3F1]">
            {activeCourier.cashSettlements!.slice(0, 5).map((st) => (
              <div key={st.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-bold text-[#17231E]">{st.note || 'توريد كاش'}</div>
                  <div className="text-xs text-[#5E6D66]">
                    {new Date(st.settledAt).toLocaleString('ar-EG')}
                  </div>
                </div>
                <span className="font-extrabold text-[#0B6B4C]">{st.amount} ج.م</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completed Orders List */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-3">
        <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
          <Receipt className="w-5 h-5 text-[#0B6B4C]" />
          <span>الطلبات اللي خلّصتها ({completedOrders.length})</span>
        </h3>

        {completedOrders.length === 0 ? (
          <p className="text-base text-[#5E6D66] py-4 text-center">
            لسه مفيش طلبات متسلمة في سجلك لحد دلوقتي.
          </p>
        ) : (
          <div className="divide-y divide-[#F0F3F1]">
            {completedOrders.map((ord) => (
              <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-base font-extrabold text-[#17231E] truncate">
                    {ord.storeName} • {ord.orderNumber}
                  </div>
                  <div className="text-sm text-[#5E6D66] truncate">
                    العميل: {ord.customerName} —{' '}
                    {new Date(ord.updatedAt || ord.createdAt).toLocaleDateString('ar-EG')}
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <div className="text-base font-extrabold text-[#0B6B4C]">
                    +{ord.deliveryFee || 15} ج.م
                  </div>
                  <div className="text-xs font-bold text-[#5E6D66]">
                    {ord.paymentMethod === 'cash_on_delivery'
                      ? `كاش ${ord.total} ج.م`
                      : 'مدفوع مسبقاً'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
