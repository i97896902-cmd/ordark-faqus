import React from 'react';
import {
  Store,
  Plus,
  Search,
  X,
  Edit3,
  Trash2,
  Power,
} from 'lucide-react';
import { Store as StoreType } from '../../../types';
import { useAdminCatalog } from '../hooks/useAdminCatalog';

interface StoresSidebarListProps {
  stores: StoreType[];
  filteredStores: StoreType[];
  catalog: ReturnType<typeof useAdminCatalog>;
  onOpenStoreReport?: (storeId: string) => void;
}

export const StoresSidebarList: React.FC<StoresSidebarListProps> = ({
  stores,
  filteredStores,
  catalog,
  onOpenStoreReport,
}) => {
  return (
    <section
      aria-label="قائمة المتاجر"
      className={`lg:col-span-5 bg-white rounded-[14px] border border-sand p-4 space-y-3 ${
        catalog.mobileShowProducts ? 'hidden lg:block' : 'block'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
            <Store className="w-5 h-5 text-brand" />
            المتاجر ({stores.length})
          </h2>
          <p className="text-[13px] text-ink-muted">
            اختر متجراً لإدارة أصنافه أو افتحه وأغلقه بضغطة واحدة
          </p>
        </div>
        <button
          type="button"
          onClick={catalog.handleOpenAddStore}
          className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[13px] font-bold flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          إضافة متجر
        </button>
      </div>

      {/* Store Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={catalog.storeSearch}
          onChange={(e) => catalog.setStoreSearch(e.target.value)}
          placeholder="ابحث باسم المتجر أو القسم..."
          className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] pr-10 pl-9 py-2 text-[15px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
        />
        {catalog.storeSearch && (
          <button
            type="button"
            onClick={() => catalog.setStoreSearch('')}
            aria-label="مسح بحث المتاجر"
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink absolute left-1.5 top-1/2 -translate-y-1/2"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Store Cards */}
      {filteredStores.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <p className="text-[15px] font-bold text-ink">لا توجد متاجر مطابقة</p>
          <p className="text-[13px] text-ink-muted">جرّب اسماً آخر أو أضف متجراً جديداً.</p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[68vh] overflow-y-auto pr-0.5">
          {filteredStores.map((store) => {
            const isSelected = catalog.selectedStore?.id === store.id;
            const isStoreActiveAndOpen = store.isOpen && store.status === 'active';

            return (
              <div
                key={store.id}
                className={`rounded-[14px] border p-3.5 transition-colors ${
                  isSelected
                    ? 'bg-brand-soft/40 border-brand'
                    : 'bg-paper/60 border-sand hover:border-ink-muted/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      catalog.setSelectedStore(store);
                      catalog.setMobileShowProducts(true);
                    }}
                    className="flex items-start gap-3 text-right flex-1 min-w-0"
                  >
                    <img
                      src={store.logo}
                      alt={store.name}
                      loading="lazy"
                      className="w-12 h-12 rounded-[8px] object-cover border border-sand bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[15px] font-bold text-ink truncate">
                          {store.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[13px] font-bold border ${
                            isStoreActiveAndOpen
                              ? 'bg-success-soft text-success border-success/20'
                              : 'bg-sand text-ink-muted border-sand'
                          }`}
                        >
                          {isStoreActiveAndOpen ? 'مفتوح' : 'مغلق'}
                        </span>
                      </div>
                      <p className="text-[13px] text-ink-muted mt-0.5 truncate">
                        {store.categoryNameAr} • توصيل {store.deliveryFee} ج.م
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isStoreActiveAndOpen}
                    aria-label={
                      isStoreActiveAndOpen
                        ? `إغلاق متجر ${store.name}`
                        : `فتح متجر ${store.name}`
                    }
                    onClick={() => catalog.handleToggleStoreOpen(store)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-[8px] border text-[13px] font-bold flex items-center gap-1.5 transition-colors shrink-0 ${
                      isStoreActiveAndOpen
                        ? 'bg-white border-sand text-ink hover:bg-sand/40'
                        : 'bg-brand text-white border-brand hover:bg-brand-deep'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {isStoreActiveAndOpen ? 'إغلاق' : 'فتح'}
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-sand flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        catalog.setSelectedStore(store);
                        catalog.setMobileShowProducts(true);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-white border border-sand text-[13px] font-bold text-brand hover:bg-brand-soft/40 transition-colors cursor-pointer"
                    >
                      الأصناف والأسعار
                    </button>
                    {onOpenStoreReport && (
                      <button
                        type="button"
                        onClick={() => onOpenStoreReport(store.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-[#F5F7F6] border border-[#E5EAE7] text-[13px] font-bold text-ink hover:bg-brand hover:text-white transition-colors cursor-pointer"
                      >
                        تقرير المبيعات
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => catalog.handleOpenEditStore(store)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-white border border-sand text-ink-secondary hover:text-ink text-[13px] font-bold flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        catalog.setDeleteTarget({
                          type: 'store',
                          id: store.id,
                          name: store.name,
                          canHideInstead: true,
                        })
                      }
                      aria-label={`حذف متجر ${store.name}`}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-[8px] bg-white border border-sand text-hibiscus hover:bg-hibiscus-soft/40 text-[13px] font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
