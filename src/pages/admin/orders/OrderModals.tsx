import React, { useState } from 'react';
import { X, XCircle, Trash2, Truck, AlertTriangle, Lock, Eye, EyeOff } from 'lucide-react';
import { Order, OrderStatus } from '../../../types';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

interface OrderModalsProps {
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
  handleSaveOrderEdit: () => Promise<void>;
  acceptingOrderWithFee: Order | null;
  setAcceptingOrderWithFee: (ord: Order | null) => void;
  acceptDeliveryFeeInput: string;
  setAcceptDeliveryFeeInput: (val: string) => void;
  acceptFeeNotesInput: string;
  setAcceptFeeNotesInput: (val: string) => void;
  isConfirmingOrderFee: boolean;
  handleConfirmAcceptWithFee: () => Promise<void>;
  deletingOrder: Order | null;
  onCloseDeleteSingleOrder: () => void;
  confirmBulkDeleteOpen: boolean;
  onCloseDeleteBulkOrders: () => void;
  deletePasswordInput: string;
  deletePasswordError: string;
  onChangeDeletePassword: (value: string) => void;
  filteredOrdersCount: number;
  isDeletingOrders: boolean;
  handleConfirmDeleteSingleOrder: () => Promise<void>;
  handleConfirmDeleteBulkOrders: () => Promise<void>;
}

interface DeleteOrderConfirmationDialogProps {
  onClose: () => void;
  titleId: string;
  title: string;
  warningContent: React.ReactNode;
  confirmLabel: string;
  confirmDisabled?: boolean;
  isDeletingOrders: boolean;
  deletePasswordInput: string;
  deletePasswordError: string;
  onChangeDeletePassword: (value: string) => void;
  onConfirm: () => Promise<void>;
}

const DeleteOrderConfirmationDialog: React.FC<DeleteOrderConfirmationDialogProps> = ({
  onClose,
  titleId,
  title,
  warningContent,
  confirmLabel,
  confirmDisabled = false,
  isDeletingOrders,
  deletePasswordInput,
  deletePasswordError,
  onChangeDeletePassword,
  onConfirm,
}) => {
  const modalRef = useDialogAccessibility(true, onClose);
  const [showPassword, setShowPassword] = useState(false);
  const inputId = `${titleId}-password`;
  const errorId = `${titleId}-password-error`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 overflow-y-auto">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surface rounded-[14px] border border-sand p-5 sm:p-6 max-w-md w-full shadow-elevated space-y-4 my-auto"
      >
        <div className="flex items-center justify-between border-b border-sand pb-3">
          <div className="flex items-center gap-2 text-[#C82333]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 id={titleId} className="text-[17px] font-bold text-ink">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isDeletingOrders}
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {warningContent}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirmDisabled && !isDeletingOrders) {
              void onConfirm();
            }
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="flex items-center gap-1.5 text-[13px] font-bold text-ink"
            >
              <Lock className="w-3.5 h-3.5 text-[#C82333]" />
              <span>كلمة مرور الحذف</span>
            </label>
            <div className="relative">
              <input
                id={inputId}
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                dir="ltr"
                autoComplete="off"
                value={deletePasswordInput}
                onChange={(e) => onChangeDeletePassword(e.target.value)}
                disabled={isDeletingOrders}
                placeholder="أدخل كلمة المرور"
                aria-invalid={Boolean(deletePasswordError)}
                aria-describedby={deletePasswordError ? errorId : undefined}
                className={`w-full min-h-[46px] ps-3.5 pe-11 py-2.5 bg-paper border rounded-[10px] text-[16px] font-bold font-mono text-ink focus:outline-none transition-colors ${
                  deletePasswordError
                    ? 'border-[#C82333] focus:border-[#C82333]'
                    : 'border-sand focus:border-[#C82333]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {deletePasswordError && (
              <p id={errorId} role="alert" className="text-[13px] font-bold text-[#C82333]">
                {deletePasswordError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isDeletingOrders}
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold text-ink-muted hover:bg-paper cursor-pointer disabled:opacity-50"
            >
              تراجع
            </button>
            <button
              type="submit"
              disabled={isDeletingOrders || confirmDisabled}
              className="min-h-11 px-5 py-2 rounded-[10px] bg-[#C82333] hover:bg-[#A61B29] text-white text-[14px] font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              <span>{isDeletingOrders ? 'جاري الحذف...' : confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const OrderModals: React.FC<OrderModalsProps> = ({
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
  handleSaveOrderEdit,
  acceptingOrderWithFee,
  setAcceptingOrderWithFee,
  acceptDeliveryFeeInput,
  setAcceptDeliveryFeeInput,
  acceptFeeNotesInput,
  setAcceptFeeNotesInput,
  isConfirmingOrderFee,
  handleConfirmAcceptWithFee,
  deletingOrder,
  onCloseDeleteSingleOrder,
  confirmBulkDeleteOpen,
  onCloseDeleteBulkOrders,
  deletePasswordInput,
  deletePasswordError,
  onChangeDeletePassword,
  filteredOrdersCount,
  isDeletingOrders,
  handleConfirmDeleteSingleOrder,
  handleConfirmDeleteBulkOrders,
}) => {
  const rejectModalRef = useDialogAccessibility(Boolean(rejectingOrder), () =>
    setRejectingOrder(null)
  );
  const editModalRef = useDialogAccessibility(Boolean(editingOrder), () =>
    setEditingOrder(null)
  );
  const acceptFeeModalRef = useDialogAccessibility(Boolean(acceptingOrderWithFee), () =>
    setAcceptingOrderWithFee(null)
  );

  const parsedFeePreview = Number(acceptDeliveryFeeInput);
  const validFeePreview =
    acceptDeliveryFeeInput.trim() !== '' &&
    Number.isFinite(parsedFeePreview) &&
    parsedFeePreview >= 0
      ? parsedFeePreview
      : 0;

  return (
    <>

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

      {/* MODAL 5: Confirm Order & Set Delivery Fee */}
      {acceptingOrderWithFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 overflow-y-auto">
          <div
            ref={acceptFeeModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="accept-fee-dialog-title"
            className="bg-surface rounded-[14px] border border-sand p-5 sm:p-6 max-w-md w-full shadow-elevated space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-sand pb-3">
              <div className="flex items-center gap-2 text-[#0B6B4C]">
                <Truck className="w-5 h-5" />
                <h3 id="accept-fee-dialog-title" className="text-[17px] font-bold text-ink">
                  تأكيد وتحديد سعر التوصيل #{acceptingOrderWithFee.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAcceptingOrderWithFee(null)}
                aria-label="إغلاق النافذة"
                className="w-10 h-10 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-[10px] bg-paper border border-sand text-[13px] space-y-1">
              <div className="font-bold text-ink">
                {acceptingOrderWithFee.customerName} — {acceptingOrderWithFee.storeName}
              </div>
              <div className="text-ink-muted">
                العنوان:{' '}
                {typeof acceptingOrderWithFee.deliveryAddress === 'string'
                  ? acceptingOrderWithFee.deliveryAddress
                  : `${acceptingOrderWithFee.deliveryAddress.city} - ${acceptingOrderWithFee.deliveryAddress.district}، ${acceptingOrderWithFee.deliveryAddress.street}`}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[14px] font-bold text-ink">
                سعر التوصيل (ج.م) — يظهر للعميل فور التأكيد
                <input
                  type="number"
                  min="0"
                  max="500"
                  step="1"
                  inputMode="decimal"
                  value={acceptDeliveryFeeInput}
                  onChange={(e) => setAcceptDeliveryFeeInput(e.target.value)}
                  placeholder="أدخل سعر التوصيل بالجنيه (مثال: 15)"
                  className="mt-1.5 w-full min-h-[46px] px-3.5 py-2.5 bg-paper border border-sand rounded-[10px] text-[16px] font-bold font-mono text-ink focus:outline-none focus:border-[#0B6B4C]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {[0, 10, 15, 20, 25, 30].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAcceptDeliveryFeeInput(String(preset))}
                    className={`min-h-[34px] px-3 py-1 rounded-[8px] border text-[13px] font-bold cursor-pointer transition-colors ${
                      acceptDeliveryFeeInput === String(preset)
                        ? 'bg-[#0B6B4C] text-white border-[#0B6B4C]'
                        : 'bg-paper text-ink border-sand hover:border-[#0B6B4C]'
                    }`}
                  >
                    {preset === 0 ? 'مجاني (0 ج.م)' : `${preset} ج.م`}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-[13px] font-bold text-ink">
              ملاحظة للعميل (اختياري)
              <input
                type="text"
                value={acceptFeeNotesInput}
                onChange={(e) => setAcceptFeeNotesInput(e.target.value)}
                placeholder="مثال: تم تأكيد طلبك وتحديد رسوم التوصيل"
                className="mt-1.5 w-full min-h-[44px] px-3.5 py-2 bg-paper border border-sand rounded-[10px] text-[16px] text-ink focus:outline-none focus:border-[#0B6B4C]"
              />
            </label>

            <div className="p-3.5 rounded-[10px] bg-[#E8F5EF] border border-[#0B6B4C]/25 space-y-1 text-[13px]">
              <div className="flex justify-between text-[#394A42]">
                <span>مجموع المنتجات:</span>
                <span className="font-bold font-mono">{acceptingOrderWithFee.subtotal} ج.م</span>
              </div>
              <div className="flex justify-between text-[#394A42]">
                <span>سعر التوصيل المحدد:</span>
                <span className="font-bold font-mono">{validFeePreview} ج.م</span>
              </div>
              {acceptingOrderWithFee.discount > 0 && (
                <div className="flex justify-between text-[#0B6B4C] font-bold">
                  <span>الخصم:</span>
                  <span className="font-mono">-{acceptingOrderWithFee.discount} ج.م</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-[#0B6B4C]/20 text-[15px] font-extrabold text-[#0B6B4C]">
                <span>الإجمالي النهائي للعميل:</span>
                <span className="font-mono">
                  {Math.max(
                    0,
                    acceptingOrderWithFee.subtotal +
                      validFeePreview -
                      (acceptingOrderWithFee.discount || 0)
                  )}{' '}
                  ج.م
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isConfirmingOrderFee}
                onClick={() => setAcceptingOrderWithFee(null)}
                className="min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold text-ink-muted hover:bg-paper cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isConfirmingOrderFee || acceptDeliveryFeeInput.trim() === ''}
                onClick={handleConfirmAcceptWithFee}
                className="min-h-11 px-5 py-2 rounded-[10px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[14px] font-bold cursor-pointer disabled:opacity-50"
              >
                {isConfirmingOrderFee
                  ? 'جاري التأكيد...'
                  : 'تأكيد وإظهار السعر للعميل'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Confirm Single Order Delete (Password-Protected) */}
      {deletingOrder && (
        <DeleteOrderConfirmationDialog
          onClose={onCloseDeleteSingleOrder}
          titleId="delete-single-order-title"
          title={`تأكيد حذف الطلب #${deletingOrder.orderNumber}`}
          warningContent={
            <div className="p-3.5 rounded-[10px] bg-[#FDF0F1] border border-[#F3D1D5] text-[13px] text-[#394A42] space-y-1">
              <p className="font-bold text-[#17231E]">
                العميل: {deletingOrder.customerName} ({deletingOrder.customerPhone})
              </p>
              <p>
                المتجر: {deletingOrder.storeName} — الإجمالي: {deletingOrder.total} ج.م
              </p>
              <p className="text-[#C82333] font-bold pt-1">
                سيتم حذف هذا الطلب نهائياً ولا يمكن التراجع عن الحذف.
              </p>
            </div>
          }
          confirmLabel="تأكيد حذف الطلب"
          isDeletingOrders={isDeletingOrders}
          deletePasswordInput={deletePasswordInput}
          deletePasswordError={deletePasswordError}
          onChangeDeletePassword={onChangeDeletePassword}
          onConfirm={handleConfirmDeleteSingleOrder}
        />
      )}

      {/* MODAL 7: Confirm Bulk Delete Orders (Password-Protected) */}
      {confirmBulkDeleteOpen && (
        <DeleteOrderConfirmationDialog
          onClose={onCloseDeleteBulkOrders}
          titleId="delete-bulk-orders-title"
          title={`تأكيد حذف الطلبات (${filteredOrdersCount})`}
          warningContent={
            <div className="p-3.5 rounded-[10px] bg-[#FDF0F1] border border-[#F3D1D5] text-[13px] text-[#394A42] space-y-1.5">
              <p className="font-bold text-[#17231E]">
                أنت على وشك حذف {filteredOrdersCount} طلب من القائمة المعروضة حالياً.
              </p>
              <p className="text-[#C82333] font-bold">
                هذا الإجراء نهائي وسيتم مسح الطلبات من لوحة الإدارة وقاعدة البيانات.
              </p>
            </div>
          }
          confirmLabel={`حذف ${filteredOrdersCount} طلب نهائياً`}
          confirmDisabled={filteredOrdersCount === 0}
          isDeletingOrders={isDeletingOrders}
          deletePasswordInput={deletePasswordInput}
          deletePasswordError={deletePasswordError}
          onChangeDeletePassword={onChangeDeletePassword}
          onConfirm={handleConfirmDeleteBulkOrders}
        />
      )}
    </>
  );
};
