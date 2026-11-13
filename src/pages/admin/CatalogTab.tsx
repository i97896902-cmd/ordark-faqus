import React, { useMemo } from 'react';
import { Store as StoreType } from '../../types';
import { useAdminCatalog } from './hooks/useAdminCatalog';
import { StoresSidebarList } from './catalog/StoresSidebarList';
import { ProductsDetailPanel } from './catalog/ProductsDetailPanel';
import { StoreFormDrawer } from './catalog/StoreFormDrawer';
import { ProductFormAndDeleteModal } from './catalog/ProductFormAndDeleteModal';

interface CatalogTabProps {
  stores: StoreType[];
  onRefreshStores: () => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
  onOpenStoreReport?: (storeId: string) => void;
}

export const CatalogTab: React.FC<CatalogTabProps> = ({
  stores,
  onRefreshStores,
  actorName,
  onNotify,
  onActivityLogged,
  onOpenStoreReport,
}) => {
  const catalog = useAdminCatalog({
    stores,
    onRefreshStores,
    actorName,
    onNotify,
    onActivityLogged,
  });

  const filteredStores = useMemo(() => {
    const q = catalog.storeSearch.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.categoryNameAr || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
    );
  }, [stores, catalog.storeSearch]);

  const filteredProducts = useMemo(() => {
    const q = catalog.productSearch.trim().toLowerCase();
    if (!q) return catalog.storeProducts;
    return catalog.storeProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [catalog.storeProducts, catalog.productSearch]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <StoresSidebarList
          stores={stores}
          filteredStores={filteredStores}
          catalog={catalog}
          onOpenStoreReport={onOpenStoreReport}
        />

        <ProductsDetailPanel
          filteredProducts={filteredProducts}
          catalog={catalog}
        />
      </div>

      <StoreFormDrawer catalog={catalog} />

      <ProductFormAndDeleteModal catalog={catalog} />
    </div>
  );
};
