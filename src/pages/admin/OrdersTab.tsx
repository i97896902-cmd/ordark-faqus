import React from 'react';
import { ShoppingBag } from 'lucide-react';
import {
  Order,
  OrderStatus,
  PaymentStatus,
} from '../../types';
import { OrderQueueFilter } from './adminConstants';
import { OrdersToolbarAndKpi } from './orders/OrdersToolbarAndKpi';
import { AdminOrderCard } from './orders/AdminOrderCard';
import { OrderModals } from './orders/OrderModals';

interface OrdersTabProps {
  orders: Order[];
  isRefreshing?: boolean;
  handleRefreshOrders?: () => Promise<void>;
  filteredOrders: Order[];
  todayStats: React.ComponentProps<typeof OrdersToolbarAndKpi>['todayStats'];
  queueCounts: Record<OrderQueueFilter, number>;
  queueFilter: OrderQueueFilter;
  setQueueFilter: (f: OrderQueueFilter) => void;
  paymentFilter: 'all' | PaymentStatus;
  setPaymentFilter: (p: 'all' | PaymentStatus) => void;
  showFilterPopover: boolean;
  setShowFilterPopover: React.Dispatch<React.SetStateAction<boolean>>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  expandedOrderId: string | null;
  setExpandedOrderId: (id: string | null) => void;
  actionLoadingId: string | null;
  soundMuted: boolean;
  setSoundMuted: React.Dispatch<React.SetStateAction<boolean>>;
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
  handleUpdatePaymentStatus: (
    orderId: string,
    newPaymentStatus: PaymentStatus,
    notes?: string
  ) => Promise<void>;
  handleOpenEditOrder: (order: Order) => void;
  handleSaveOrderEdit: () => Promise<void>;
  acceptingOrderWithFee: Order | null;
  setAcceptingOrderWithFee: (ord: Order | null) => void;
  acceptDeliveryFeeInput: string;
  setAcceptDeliveryFeeInput: (val: string) => void;
  acceptFeeNotesInput: string;
  setAcceptFeeNotesInput: (val: string) => void;
  isConfirmingOrderFee: boolean;
  handleOpenAcceptWithFee: (order: Order) => void;
  handleConfirmAcceptWithFee: () => Promise<void>;
  deletingOrder: Order | null;
  confirmBulkDeleteOpen: boolean;
  deletePasswordInput: string;
  deletePasswordError: string;
  isDeletingOrders: boolean;
  handleOpenDeleteSingleOrder: (ord: Order) => void;
  handleCloseDeleteSingleOrder: () => void;
  handleOpenDeleteBulkOrders: () => void;
  handleCloseDeleteBulkOrders: () => void;
  handleChangeDeletePassword: (value: string) => void;
  handleExportOrdersExcel: () => void;
  handleConfirmDeleteSingleOrder: () => Promise<void>;
  handleConfirmDeleteBulkOrders: () => Promise<void>;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

export const OrdersTab: React.FC<OrdersTabProps> = ({
  orders,
  isRefreshing,
  handleRefreshOrders,
  filteredOrders,
  todayStats,
  queueCounts,
  queueFilter,
  setQueueFilter,
  setPaymentFilter,
  searchQuery,
  setSearchQuery,
  expandedOrderId,
  setExpandedOrderId,
  actionLoadingId,
  soundMuted,
  setSoundMuted,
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
  handleUpdatePaymentStatus,
  handleOpenEditOrder,
  handleSaveOrderEdit,
  acceptingOrderWithFee,
  setAcceptingOrderWithFee,
  acceptDeliveryFeeInput,
  setAcceptDeliveryFeeInput,
  acceptFeeNotesInput,
  setAcceptFeeNotesInput,
  isConfirmingOrderFee,
  handleOpenAcceptWithFee,
  handleConfirmAcceptWithFee,
  deletingOrder,
  confirmBulkDeleteOpen,
  deletePasswordInput,
  deletePasswordError,
  isDeletingOrders,
  handleOpenDeleteSingleOrder,
  handleCloseDeleteSingleOrder,
  handleOpenDeleteBulkOrders,
  handleCloseDeleteBulkOrders,
  handleChangeDeletePassword,
  handleExportOrdersExcel,
  handleConfirmDeleteSingleOrder,
  handleConfirmDeleteBulkOrders,
  onTrackOrderAsCustomer,
}) => {
  return (
    <div className="space-y-4">
      <OrdersToolbarAndKpi
        todayStats={todayStats}
        queueCounts={queueCounts}
        queueFilter={queueFilter}
        setQueueFilter={setQueueFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        soundMuted={soundMuted}
        setSoundMuted={setSoundMuted}
        isRefreshing={isRefreshing}
        onRefreshOrders={handleRefreshOrders}
        totalOrdersCount={orders.length}
        filteredOrdersCount={filteredOrders.length}
        onExportOrdersExcel={handleExportOrdersExcel}
        onRequestBulkDeleteOrders={handleOpenDeleteBulkOrders}
      />

      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-[18px] border border-[#E6EBE8] shadow-[0_2px_10px_rgba(15,23,42,0.03)] p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-[12px] bg-[#F2F6F4] text-[#5C6B64] flex items-center justify-center mx-auto">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <h3 className="text-[16px] font-bold text-[#14221C]">
            {orders.length === 0
              ? 'لا توجد طلبات مسجلة حالياً.'
              : 'لا توجد طلبات تطابق البحث أو التصفية الحالية.'}
          </h3>
          {orders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQueueFilter('all');
                setPaymentFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-[10px] bg-[#0B6B4C] hover:bg-[#09593F] text-white text-[13px] font-bold transition-colors cursor-pointer"
            >
              عرض كل الطلبات ({orders.length})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3" aria-live="polite">
          {filteredOrders.map((ord) => (
            <AdminOrderCard
              key={ord.id}
              ord={ord}
              isExpanded={expandedOrderId === ord.id}
              onToggleExpand={() =>
                setExpandedOrderId(expandedOrderId === ord.id ? null : ord.id)
              }
              actionLoadingId={actionLoadingId}
              onRejectOrder={(val) => {
                setRejectingOrder(val);
                setRejectReason('');
              }}
              onOpenEditOrder={handleOpenEditOrder}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onUpdatePaymentStatus={handleUpdatePaymentStatus}
              onRequestAcceptWithFee={handleOpenAcceptWithFee}
              onRequestDeleteOrder={handleOpenDeleteSingleOrder}
              onTrackOrderAsCustomer={onTrackOrderAsCustomer}
            />
          ))}
        </div>
      )}

      <OrderModals
        rejectingOrder={rejectingOrder}
        setRejectingOrder={setRejectingOrder}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        editingOrder={editingOrder}
        setEditingOrder={setEditingOrder}
        editOrderItems={editOrderItems}
        setEditOrderItems={setEditOrderItems}
        editOrderDeliveryFee={editOrderDeliveryFee}
        setEditOrderDeliveryFee={setEditOrderDeliveryFee}
        editOrderDiscount={editOrderDiscount}
        setEditOrderDiscount={setEditOrderDiscount}
        editOrderNotes={editOrderNotes}
        setEditOrderNotes={setEditOrderNotes}
        isSavingOrderEdit={isSavingOrderEdit}
        previewImage={previewImage}
        setPreviewImage={setPreviewImage}
        handleUpdateOrderStatus={handleUpdateOrderStatus}
        handleSaveOrderEdit={handleSaveOrderEdit}
        acceptingOrderWithFee={acceptingOrderWithFee}
        setAcceptingOrderWithFee={setAcceptingOrderWithFee}
        acceptDeliveryFeeInput={acceptDeliveryFeeInput}
        setAcceptDeliveryFeeInput={setAcceptDeliveryFeeInput}
        acceptFeeNotesInput={acceptFeeNotesInput}
        setAcceptFeeNotesInput={setAcceptFeeNotesInput}
        isConfirmingOrderFee={isConfirmingOrderFee}
        handleConfirmAcceptWithFee={handleConfirmAcceptWithFee}
        deletingOrder={deletingOrder}
        onCloseDeleteSingleOrder={handleCloseDeleteSingleOrder}
        confirmBulkDeleteOpen={confirmBulkDeleteOpen}
        onCloseDeleteBulkOrders={handleCloseDeleteBulkOrders}
        deletePasswordInput={deletePasswordInput}
        deletePasswordError={deletePasswordError}
        onChangeDeletePassword={handleChangeDeletePassword}
        filteredOrdersCount={filteredOrders.length}
        isDeletingOrders={isDeletingOrders}
        handleConfirmDeleteSingleOrder={handleConfirmDeleteSingleOrder}
        handleConfirmDeleteBulkOrders={handleConfirmDeleteBulkOrders}
      />
    </div>
  );
};

export default OrdersTab;
