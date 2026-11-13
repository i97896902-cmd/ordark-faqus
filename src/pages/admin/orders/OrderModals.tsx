import React from 'react';
import { X, XCircle, Trash2, UserCheck } from 'lucide-react';
import { Order, OrderStatus, DeliveryCourier } from '../../../types';
import { ORDER_STATUS_LABELS } from '../adminConstants';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

interface OrderModalsProps {
  couriers: DeliveryCourier[];
  actionLoadingId: string | null;
  assigningOrder: Order | null;
  setAssigningOrder: (ord: Order | null) => void;
  rejectingOrder: { order: Order; mode: 'rejected' | 'cancelled' } | null;
  setRejectingOrder: (val: { order: Order; mode: 'rejected' | 'cancelled' } | null) => void;
  rejectReason: string;
  setRejectReason: (r: string) => void;
  editingOrder: Order | null;
  setEditingOrder: (ord: Order | null) => void;
  editOrderItems: Order['items'];
  setEditOrderItems: (items: Order['items']) => void;
  editOrderDeliveryFee: number;
  setEditOrderDeliveryFee: (fee: number) => void;
  editOrderDiscount: number;
  setEditOrderDiscount: (disc: number) => void;
  editOrderNotes: string;
  setEditOrderNotes: (notes: string) => void;
  isSavingOrderEdit: boolean;
  previewImage: string | null;
  setPreviewImage: (url: string | null) => void;
  handleUpdateOrderStatus: (
    orderId: string,
    newStatus: OrderStatus,
    reason?: string,
    customSuccessMessage?: string
  ) => Promise<void>;
  handleAssignCourierInOneStep: (order: Order, courier: DeliveryCourier) => Promise<void>;
  handleSaveOrderEdit: () => Promise<void>;
}

export const OrderModals: React.FC<OrderModalsProps> = ({
  couriers,
  actionLoadingId,
  assigningOrder,
  setAssigningOrder,
  rejectingOrder,
  setRejectingOrder,
  rejectReason,
  setRejectReason,
  editingOrder,
  setEditingOrder,
  editOrderItems,
  setEditOrderItems,
  editOrderDeliveryFee,
  setEditOrderDeliveryFee,
  editOrderDiscount,
  setEditOrderDiscount,
  editOrderNotes,
  setEditOrderNotes,
  isSavingOrderEdit,
  previewImage,
  setPreviewImage,
  handleUpdateOrderStatus,
  handleAssignCourierInOneStep,
  handleSaveOrderEdit,
}) => {
  const assignModalRef = useDialogAccessibility(Boolean(assigningOrder), () =>
    setAssigningOrder(null)
  );
  const rejectModalRef = useDialogAccessibility(Boolean(rejectingOrder), () =>
    setRejectingOrder(null)
  );
  const editModalRef = useDialogAccessibility(Boolean(editingOrder), () =>
    setEditingOrder(null)
  );

  return (
    <>
      {/* MODAL 1: 1-Step Courier Assignment Dialog */}
      {assigningOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60">
          <div
            ref={assignModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-courier-dialog-title"
            className="bg-surface rounded-[14px] border border-sand p-5 sm:p-6 max-w-md w-full shadow-elevated space-y-4"
          >
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-brand" />
                <h3 id="assign-courier-dialog-title" className="text-[17px] font-bold text-ink">
                  إسناد الطلب #{assigningOrder.orderNumber} لمندوب
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssigningOrder(null)}
                aria-label="إغلاق نافذة إسناد المندوب"
                className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[13px] text-ink-muted">
              اختر المندوب لإسناد الطلب وتحويل حالته مباشرة إلى «{ORDER_STATUS_LABELS.out_for_delivery}»:
            </p>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {couriers.length === 0 ? (
                <div className="p-4 text-center text-[13px] text-ink-muted bg-paper rounded-[8px]">
                  لا يوجد مناديب مسجلون حالياً.
                </div>
              ) : (
                couriers.map((courier) => {
                  const isAvailable = courier.status === 'available';
                  return (
                    <button
                      key={courier.id}
                      type="button"
                      disabled={actionLoadingId === assigningOrder.id}
                      onClick={() => handleAssignCourierInOneStep(assigningOrder, courier)}
                      className="w-full min-h-14 p-3 rounded-[8px] bg-paper hover:bg-brand-light border border-sand hover:border-brand flex items-center justify-between gap-3 text-start transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="text-[15px] font-bold text-ink">{courier.name}</div>
                        <div className="text-[13px] text-ink-muted">{courier.currentZone}</div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[13px] font-bold shrink-0 ${
                          isAvailable
                            ? 'bg-brand text-white'
                            : courier.status === 'busy'
                            ? 'bg-warning-light text-warning'
                            : 'bg-surface text-ink-muted border border-sand'
                        }`}
                      >
                        {isAvailable
                          ? 'متاح الآن'
                          : courier.status === 'busy'
                          ? 'في توصيلة'
                          : 'غير متصل'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Reject / Cancel Order Reason Dialog */}
      {rejectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60">
          <div
            ref={rejectModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-order-dialog-title"
            className="bg-surface rounded-[14px] border border-sand p-5 sm:p-6 max-w-md w-full shadow-elevated space-y-4"
          >
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <div className="flex items-center gap-2 text-hibiscus">
                <XCircle className="w-5 h-5" />
                <h3 id="reject-order-dialog-title" className="text-[17px] font-bold">
                  {rejectingOrder.mode === 'rejected' ? 'رفض الطلب' : 'إلغاء الطلب'} #
                  {rejectingOrder.order.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectingOrder(null)}
                aria-label="إغلاق النافذة"
                className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block text-[13px] font-bold text-ink">
              سبب {rejectingOrder.mode === 'rejected' ? 'الرفض' : 'الإلغاء'} (يظهر للعميل في التتبع):
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="مثال: الصنف غير متوفر حالياً في المتجر..."
                className="mt-1.5 w-full p-3 bg-paper border border-sand rounded-[8px] text-[15px] text-ink focus:outline-none focus:border-hibiscus"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingOrder(null)}
                className="min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold text-ink-muted hover:bg-paper cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={async () => {
                  const targetMode = rejectingOrder.mode;
                  await handleUpdateOrderStatus(
                    rejectingOrder.order.id,
                    targetMode,
                    rejectReason.trim() ||
                      (targetMode === 'rejected'
                        ? 'تعذر قبول الطلب حالياً'
                        : 'تم إلغاء الطلب من الإدارة'),
                    targetMode === 'rejected' ? 'تم رفض الطلب' : 'تم إلغاء الطلب'
                  );
                  setRejectingOrder(null);
                }}
                className="min-h-11 px-5 py-2 rounded-[8px] bg-hibiscus text-white text-[13px] font-bold cursor-pointer"
              >
                {rejectingOrder.mode === 'rejected' ? 'تأكيد رفض الطلب' : 'تأكيد إلغاء الطلب'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Edit Order Items & Fees */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 overflow-y-auto">
          <div
            ref={editModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-order-dialog-title"
            className="bg-surface rounded-[14px] border border-sand p-5 sm:p-6 max-w-xl w-full shadow-elevated space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <h3 id="edit-order-dialog-title" className="text-[17px] font-bold text-ink">
                تعديل الطلب #{editingOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                aria-label="إغلاق نافذة التعديل"
                className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              {editOrderItems.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-paper rounded-[8px] border border-sand flex items-center justify-between gap-2 text-[13px]"
                >
                  <div className="font-bold text-ink truncate flex-1">{item.productName}</div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1">
                      <span className="text-ink-muted">السعر:</span>
                      <input
                        type="number"
                        min="1"
                        value={item.unitPrice}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value));
                          const next = [...editOrderItems];
                          const target = next[idx];
                          if (!target) return;
                          target.unitPrice = val;
                          target.totalPrice = val * target.quantity;
                          setEditOrderItems(next);
                        }}
                        className="w-16 min-h-9 p-1 bg-surface border border-sand rounded-[8px] text-center font-bold"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-ink-muted">الكمية:</span>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value));
                          const next = [...editOrderItems];
                          const target = next[idx];
                          if (!target) return;
                          target.quantity = val;
                          target.totalPrice = val * target.unitPrice;
                          setEditOrderItems(next);
                        }}
                        className="w-14 min-h-9 p-1 bg-surface border border-sand rounded-[8px] text-center font-bold"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditOrderItems(editOrderItems.filter((_, i) => i !== idx))
                      }
                      aria-label={`حذف صنف ${item.productName}`}
                      className="w-9 h-9 rounded-[8px] flex items-center justify-center text-hibiscus hover:bg-hibiscus-light cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <label className="text-[13px] font-bold text-ink block">
                  رسوم التوصيل (ج.م)
                  <input
                    type="number"
                    min="0"
                    value={editOrderDeliveryFee}
                    onChange={(e) => setEditOrderDeliveryFee(Number(e.target.value))}
                    className="mt-1 w-full min-h-11 p-2.5 bg-paper border border-sand rounded-[8px]"
                  />
                </label>
                <label className="text-[13px] font-bold text-ink block">
                  مبلغ الخصم (ج.م)
                  <input
                    type="number"
                    min="0"
                    value={editOrderDiscount}
                    onChange={(e) => setEditOrderDiscount(Number(e.target.value))}
                    className="mt-1 w-full min-h-11 p-2.5 bg-paper border border-sand rounded-[8px]"
                  />
                </label>
              </div>

              <label className="text-[13px] font-bold text-ink block">
                ملاحظة التعديل للعميل
                <input
                  type="text"
                  value={editOrderNotes}
                  onChange={(e) => setEditOrderNotes(e.target.value)}
                  placeholder="مثال: تم تعديل رسوم التوصيل أو الكمية بناءً على طلبك"
                  className="mt-1 w-full min-h-11 p-2.5 bg-paper border border-sand rounded-[8px]"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-sand">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold text-ink-muted hover:bg-paper cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isSavingOrderEdit || editOrderItems.length === 0}
                onClick={handleSaveOrderEdit}
                className="min-h-11 px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[13px] font-bold cursor-pointer disabled:opacity-50"
              >
                {isSavingOrderEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Receipt Image Preview */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="معاينة إيصال الدفع"
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/80 cursor-pointer"
        >
          <div className="relative max-w-xl max-h-[90vh] bg-surface rounded-[14px] p-2 border border-sand">
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label="إغلاق معاينة الصورة"
              className="absolute top-3 end-3 w-10 h-10 rounded-full bg-ink text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImage}
              alt="إيصال التحويل"
              className="max-w-full max-h-[82vh] object-contain rounded-[8px]"
            />
          </div>
        </div>
      )}
    </>
  );
};
