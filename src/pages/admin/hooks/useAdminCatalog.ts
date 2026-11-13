import { useState, useEffect, useCallback } from 'react';
import {
  Store as StoreType,
  Product,
  StoreCategory,
} from '../../../types';
import {
  createStore,
  updateStore,
  setStoreStatus,
} from '../../../services/storeService';
import {
  getProductsByStore,
  addProduct,
  updateProduct,
  deleteProduct,
} from '../../../services/productService';
import { deleteStoreAndProducts } from '../../../services/adminService';
import { CATEGORY_OPTIONS, recordAdminActivity } from '../adminConstants';

interface UseAdminCatalogOptions {
  stores: StoreType[];
  onRefreshStores: () => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

export function useAdminCatalog({
  stores,
  onRefreshStores,
  actorName,
  onNotify,
  onActivityLogged,
}: UseAdminCatalogOptions) {
  const [selectedStore, setSelectedStore] = useState<StoreType | null>(stores[0] || null);
  const [mobileShowProducts, setMobileShowProducts] = useState<boolean>(false);
  const [storeSearch, setStoreSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [storeProducts, setStoreProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);

  // Track inline price edits and "تم الحفظ" indicators per product ID
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [savingProductIds, setSavingProductIds] = useState<Record<string, boolean>>({});
  const [savedProductIds, setSavedProductIds] = useState<Record<string, boolean>>({});

  // Store Drawer state
  const [showStoreDrawer, setShowStoreDrawer] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreType | null>(null);
  const [storeName, setStoreName] = useState('');
  const [storeCategory, setStoreCategory] = useState<StoreCategory>('restaurant');
  const [storeDesc, setStoreDesc] = useState('');
  const [storeDeliveryFee, setStoreDeliveryFee] = useState('15');
  const [storeDeliveryTime, setStoreDeliveryTime] = useState('25');
  const [storeMinOrder, setStoreMinOrder] = useState('40');
  const [storePhone, setStorePhone] = useState('01000000000');
  const [storeAddress, setStoreAddress] = useState('شارع الدروس، فاقوس');
  const [storeHours, setStoreHours] = useState('10:00 ص - 01:00 ص');
  const [storeLogo, setStoreLogo] = useState('/placeholders/restaurant.svg');
  const [storeCover, setStoreCover] = useState('/placeholders/restaurant.svg');
  const [storeTags, setStoreTags] = useState<string[]>([]);
  const [showStoreAdvanced, setShowStoreAdvanced] = useState(false);
  const [storeErrors, setStoreErrors] = useState<Record<string, string>>({});
  const [isSubmittingStore, setIsSubmittingStore] = useState(false);

  // Product Drawer state
  const [showProductDrawer, setShowProductDrawer] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCategory, setProdCategory] = useState('الأطباق الرئيسية');
  const [prodAvailable, setProdAvailable] = useState(true);
  const [prodDesc, setProdDesc] = useState('');
  const [prodOrigPrice, setProdOrigPrice] = useState('');
  const [prodImage, setProdImage] = useState('/placeholders/restaurant.svg');
  const [showProductAdvanced, setShowProductAdvanced] = useState(false);
  const [productErrors, setProductErrors] = useState<Record<string, string>>({});
  const [isSubmittingProduct, setIsSubmittingProduct] = useState(false);

  // Delete / Hide Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'store' | 'product';
    id: string;
    name: string;
    canHideInstead: boolean;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Keep selectedStore synchronized with stores array
  useEffect(() => {
    if (stores.length > 0) {
      if (!selectedStore) {
        setSelectedStore(stores[0] ?? null);
      } else {
        const refreshed = stores.find((s) => s.id === selectedStore.id);
        if (refreshed) {
          setSelectedStore(refreshed);
        } else {
          setSelectedStore(stores[0] ?? null);
        }
      }
    } else {
      setSelectedStore(null);
    }
  }, [stores, selectedStore?.id]);

  // Load products when selectedStore changes
  useEffect(() => {
    if (!selectedStore) {
      setStoreProducts([]);
      return;
    }
    let active = true;
    setIsLoadingProducts(true);
    getProductsByStore(selectedStore.id)
      .then((prods) => {
        if (!active) return;
        setStoreProducts(prods);
        const priceMap: Record<string, string> = {};
        prods.forEach((p) => {
          priceMap[p.id] = String(p.price);
        });
        setInlinePrices(priceMap);
      })
      .catch(console.warn)
      .finally(() => {
        if (active) setIsLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [selectedStore?.id]);

  // 1-Click Toggle Store Open / Closed
  const handleToggleStoreOpen = useCallback(
    async (store: StoreType) => {
      const nextOpen = !(store.isOpen && store.status === 'active');
      try {
        await updateStore(store.id, {
          isOpen: nextOpen,
          status: 'active',
        });
        onRefreshStores();
        recordAdminActivity(
          nextOpen ? 'فتح المتجر للطلبات' : 'إغلاق المتجر مؤقتاً',
          store.name,
          actorName
        );
        onActivityLogged();
        onNotify(
          nextOpen ? `تم فتح متجر «${store.name}»` : `تم إغلاق متجر «${store.name}»`,
          'success'
        );
      } catch {
        onNotify('تعذر تغيير حالة المتجر. تحقق من الاتصال وأعد المحاولة.', 'error');
      }
    },
    [onRefreshStores, actorName, onNotify, onActivityLogged]
  );

  // Inline Product Price Save (no modal needed)
  const handleInlinePriceCommit = useCallback(
    async (product: Product, rawPriceValue: string) => {
      const parsed = Number(rawPriceValue);
      if (Number.isNaN(parsed) || parsed <= 0) {
        setInlinePrices((prev) => ({ ...prev, [product.id]: String(product.price) }));
        onNotify('يرجى إدخال سعر صحيح أكبر من صفر.', 'error');
        return;
      }
      if (parsed === product.price) return;

      setSavingProductIds((prev) => ({ ...prev, [product.id]: true }));
      try {
        await updateProduct(product.id, { price: parsed });
        setStoreProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, price: parsed } : p))
        );
        setSavedProductIds((prev) => ({ ...prev, [product.id]: true }));
        setTimeout(() => {
          setSavedProductIds((prev) => ({ ...prev, [product.id]: false }));
        }, 2200);
        recordAdminActivity(
          `تعديل سعر الصنف إلى ${parsed} ج.م`,
          `${product.name} (${selectedStore?.name || ''})`,
          actorName
        );
        onActivityLogged();
      } catch {
        onNotify('تعذر حفظ السعر الجديد. تحقق من الاتصال وأعد المحاولة.', 'error');
      } finally {
        setSavingProductIds((prev) => ({ ...prev, [product.id]: false }));
      }
    },
    [selectedStore?.name, actorName, onNotify, onActivityLogged]
  );

  // Inline Product Availability Toggle (no modal needed)
  const handleInlineAvailabilityToggle = useCallback(
    async (product: Product) => {
      const nextAvail = !product.isAvailable;
      setSavingProductIds((prev) => ({ ...prev, [product.id]: true }));
      try {
        await updateProduct(product.id, { isAvailable: nextAvail });
        setStoreProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, isAvailable: nextAvail } : p))
        );
        setSavedProductIds((prev) => ({ ...prev, [product.id]: true }));
        setTimeout(() => {
          setSavedProductIds((prev) => ({ ...prev, [product.id]: false }));
        }, 2200);
        recordAdminActivity(
          nextAvail ? 'إتاحة الصنف للطلب' : 'إيقاف الصنف مؤقتاً',
          `${product.name} (${selectedStore?.name || ''})`,
          actorName
        );
        onActivityLogged();
      } catch {
        onNotify('تعذر تحديث إتاحة الصنف.', 'error');
      } finally {
        setSavingProductIds((prev) => ({ ...prev, [product.id]: false }));
      }
    },
    [selectedStore?.name, actorName, onNotify, onActivityLogged]
  );

  // Open Store Drawer (Create or Edit)
  const handleOpenAddStore = useCallback(() => {
    setEditingStore(null);
    setStoreName('');
    setStoreCategory('restaurant');
    setStoreDesc('');
    setStoreDeliveryFee('15');
    setStoreDeliveryTime('25');
    setStoreMinOrder('40');
    setStorePhone('01000000000');
    setStoreAddress('شارع الدروس، فاقوس');
    setStoreHours('10:00 ص - 01:00 ص');
    setStoreLogo('/placeholders/restaurant.svg');
    setStoreCover('/placeholders/restaurant.svg');
    setStoreTags([]);
    setShowStoreAdvanced(false);
    setStoreErrors({});
    setShowStoreDrawer(true);
  }, []);

  const handleOpenEditStore = useCallback((store: StoreType) => {
    setEditingStore(store);
    setStoreName(store.name);
    setStoreCategory(store.category);
    setStoreDesc(store.description);
    setStoreDeliveryFee(String(store.deliveryFee));
    setStoreDeliveryTime(String(store.deliveryTimeMinutes));
    setStoreMinOrder(String(store.minOrder));
    setStorePhone(store.phone || '01000000000');
    setStoreAddress(store.address || 'فاقوس');
    setStoreHours(store.workingHoursText || '10:00 ص - 01:00 ص');
    setStoreLogo(store.logo || '/placeholders/restaurant.svg');
    setStoreCover(store.coverImage || '/placeholders/restaurant.svg');
    setStoreTags(Array.isArray(store.tags) ? store.tags : []);
    setShowStoreAdvanced(false);
    setStoreErrors({});
    setShowStoreDrawer(true);
  }, []);

  const handleToggleStoreTag = useCallback((tag: string) => {
    setStoreTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const handleSaveStore = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const errors: Record<string, string> = {};
      if (!storeName.trim()) {
        errors.name = 'يرجى كتابة اسم المتجر.';
      }
      if (Number(storeDeliveryFee) < 0 || Number.isNaN(Number(storeDeliveryFee))) {
        errors.deliveryFee = 'يرجى إدخال رسوم توصيل صحيحة (0 أو أكثر).';
      }
      if (Object.keys(errors).length > 0) {
        setStoreErrors(errors);
        return;
      }

      setIsSubmittingStore(true);
      try {
        const catObj = CATEGORY_OPTIONS.find((c) => c.id === storeCategory);
        if (editingStore) {
          await updateStore(editingStore.id, {
            name: storeName.trim(),
            arabicName: storeName.trim(),
            category: storeCategory,
            categoryNameAr: catObj?.labelAr || 'متجر',
            description: storeDesc.trim() || 'متجر معتمد في فاقوس',
            deliveryFee: Number(storeDeliveryFee) || 15,
            deliveryTimeMinutes: Number(storeDeliveryTime) || 25,
            minOrder: Number(storeMinOrder) || 30,
            phone: storePhone.trim(),
            address: storeAddress.trim(),
            workingHoursText: storeHours.trim(),
            logo: storeLogo.trim() || '/placeholders/restaurant.svg',
            coverImage: storeCover.trim() || '/placeholders/restaurant.svg',
            tags: storeTags,
          });
          recordAdminActivity('تعديل بيانات المتجر', storeName.trim(), actorName);
          onNotify(`تم حفظ تعديلات متجر «${storeName.trim()}»`, 'success');
        } else {
          await createStore({
            name: storeName.trim(),
            arabicName: storeName.trim(),
            description: storeDesc.trim() || 'متجر معتمد في فاقوس',
            category: storeCategory,
            categoryNameAr: catObj?.labelAr || 'متجر',
            logo: storeLogo.trim() || '/placeholders/restaurant.svg',
            coverImage: storeCover.trim() || '/placeholders/restaurant.svg',
            deliveryFee: Number(storeDeliveryFee) || 15,
            deliveryTimeMinutes: Number(storeDeliveryTime) || 25,
            minOrder: Number(storeMinOrder) || 30,
            phone: storePhone.trim(),
            address: storeAddress.trim(),
            workingHoursText: storeHours.trim(),
            isOpen: true,
            status: 'active',
            ratingScore: 4.8,
            ratingCount: 10,
            tags: storeTags,
          });
          recordAdminActivity('إضافة متجر جديد', storeName.trim(), actorName);
          onNotify(`تم إضافة متجر «${storeName.trim()}»`, 'success');
        }
        onActivityLogged();
        onRefreshStores();
        setShowStoreDrawer(false);
      } catch {
        onNotify('تعذر حفظ بيانات المتجر. تحقق من الاتصال وأعد المحاولة.', 'error');
      } finally {
        setIsSubmittingStore(false);
      }
    },
    [
      editingStore,
      storeName,
      storeCategory,
      storeDesc,
      storeDeliveryFee,
      storeDeliveryTime,
      storeMinOrder,
      storePhone,
      storeAddress,
      storeHours,
      storeLogo,
      storeCover,
      storeTags,
      actorName,
      onRefreshStores,
      onNotify,
      onActivityLogged,
    ]
  );

  // Open Product Drawer (Create or Edit)
  const handleOpenAddProduct = useCallback(() => {
    setEditingProduct(null);
    setProdName('');
    setProdPrice('');
    setProdCategory('الأطباق الرئيسية');
    setProdAvailable(true);
    setProdDesc('');
    setProdOrigPrice('');
    setProdImage('/placeholders/restaurant.svg');
    setShowProductAdvanced(false);
    setProductErrors({});
    setShowProductDrawer(true);
  }, []);

  const handleOpenEditProduct = useCallback((prod: Product) => {
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdPrice(String(prod.price));
    setProdCategory(prod.category || 'الأطباق الرئيسية');
    setProdAvailable(prod.isAvailable);
    setProdDesc(prod.description || '');
    setProdOrigPrice(prod.originalPrice ? String(prod.originalPrice) : '');
    setProdImage(prod.image || '/placeholders/restaurant.svg');
    setShowProductAdvanced(false);
    setProductErrors({});
    setShowProductDrawer(true);
  }, []);

  const handleSaveProduct = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedStore) return;

      const errors: Record<string, string> = {};
      if (!prodName.trim()) {
        errors.name = 'يرجى إدخال اسم الصنف.';
      }
      if (!prodPrice || Number(prodPrice) <= 0 || Number.isNaN(Number(prodPrice))) {
        errors.price = 'يرجى إدخال سعر صحيح أكبر من صفر.';
      }
      if (Object.keys(errors).length > 0) {
        setProductErrors(errors);
        return;
      }

      setIsSubmittingProduct(true);
      try {
        const numericPrice = Number(prodPrice);
        if (editingProduct) {
          await updateProduct(editingProduct.id, {
            name: prodName.trim(),
            price: numericPrice,
            category: prodCategory.trim() || 'الأطباق الرئيسية',
            isAvailable: prodAvailable,
            description: prodDesc.trim(),
            originalPrice: prodOrigPrice ? Number(prodOrigPrice) : undefined,
            image: prodImage.trim() || '/placeholders/restaurant.svg',
          });
          recordAdminActivity(
            'تعديل بيانات الصنف',
            `${prodName.trim()} (${selectedStore.name})`,
            actorName
          );
          onNotify(`تم حفظ تعديلات «${prodName.trim()}»`, 'success');
        } else {
          await addProduct({
            storeId: selectedStore.id,
            name: prodName.trim(),
            price: numericPrice,
            category: prodCategory.trim() || 'الأطباق الرئيسية',
            isAvailable: prodAvailable,
            description: prodDesc.trim(),
            originalPrice: prodOrigPrice ? Number(prodOrigPrice) : undefined,
            image: prodImage.trim() || '/placeholders/restaurant.svg',
          });
          recordAdminActivity(
            'إضافة صنف جديد',
            `${prodName.trim()} (${selectedStore.name})`,
            actorName
          );
          onNotify(`تمت إضافة الصنف «${prodName.trim()}»`, 'success');
        }
        onActivityLogged();
        const refreshed = await getProductsByStore(selectedStore.id);
        setStoreProducts(refreshed);
        const priceMap: Record<string, string> = {};
        refreshed.forEach((p) => {
          priceMap[p.id] = String(p.price);
        });
        setInlinePrices(priceMap);
        setShowProductDrawer(false);
      } catch {
        onNotify('تعذر حفظ الصنف. تحقق من الاتصال وأعد المحاولة.', 'error');
      } finally {
        setIsSubmittingProduct(false);
      }
    },
    [
      selectedStore,
      editingProduct,
      prodName,
      prodPrice,
      prodCategory,
      prodAvailable,
      prodDesc,
      prodOrigPrice,
      prodImage,
      actorName,
      onNotify,
      onActivityLogged,
    ]
  );

  // Hide/Disable instead of final delete
  const handleHideInsteadOfDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'store') {
        await setStoreStatus(deleteTarget.id, 'suspended');
        await updateStore(deleteTarget.id, { isOpen: false });
        onRefreshStores();
        recordAdminActivity('إيقاف وإخفاء المتجر مؤقتاً', deleteTarget.name, actorName);
        onNotify(`تم إيقاف متجر «${deleteTarget.name}» مؤقتاً بدلاً من حذفه`, 'success');
      } else {
        await updateProduct(deleteTarget.id, { isAvailable: false });
        setStoreProducts((prev) =>
          prev.map((p) => (p.id === deleteTarget.id ? { ...p, isAvailable: false } : p))
        );
        recordAdminActivity('إيقاف إتاحة الصنف مؤقتاً', deleteTarget.name, actorName);
        onNotify(`تم إيقاف الصنف «${deleteTarget.name}» مؤقتاً بدلاً من حذفه`, 'success');
      }
      onActivityLogged();
      setDeleteTarget(null);
    } catch {
      onNotify('تعذر إيقاف العنصر مؤقتاً.', 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, actorName, onRefreshStores, onNotify, onActivityLogged]);

  // Final destructive delete
  const handleConfirmFinalDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'store') {
        await deleteStoreAndProducts(deleteTarget.id);
        onRefreshStores();
        recordAdminActivity('حذف المتجر وجميع منتجاته نهائياً', deleteTarget.name, actorName);
        onNotify(`تم حذف متجر «${deleteTarget.name}» نهائياً`, 'success');
      } else {
        await deleteProduct(deleteTarget.id);
        setStoreProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        recordAdminActivity('حذف الصنف نهائياً', deleteTarget.name, actorName);
        onNotify(`تم حذف الصنف «${deleteTarget.name}» نهائياً`, 'success');
      }
      onActivityLogged();
      setDeleteTarget(null);
    } catch {
      onNotify('تعذر الحذف النهائي. تحقق من الاتصال وأعد المحاولة.', 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, actorName, onRefreshStores, onNotify, onActivityLogged]);

  return {
    selectedStore,
    setSelectedStore,
    mobileShowProducts,
    setMobileShowProducts,
    storeSearch,
    setStoreSearch,
    productSearch,
    setProductSearch,
    storeProducts,
    isLoadingProducts,
    inlinePrices,
    setInlinePrices,
    savingProductIds,
    savedProductIds,
    handleToggleStoreOpen,
    handleInlinePriceCommit,
    handleInlineAvailabilityToggle,
    showStoreDrawer,
    setShowStoreDrawer,
    editingStore,
    storeName,
    setStoreName,
    storeCategory,
    setStoreCategory,
    storeDesc,
    setStoreDesc,
    storeDeliveryFee,
    setStoreDeliveryFee,
    storeDeliveryTime,
    setStoreDeliveryTime,
    storeMinOrder,
    setStoreMinOrder,
    storePhone,
    setStorePhone,
    storeAddress,
    setStoreAddress,
    storeHours,
    setStoreHours,
    storeLogo,
    setStoreLogo,
    storeCover,
    setStoreCover,
    storeTags,
    handleToggleStoreTag,
    showStoreAdvanced,
    setShowStoreAdvanced,
    storeErrors,
    setStoreErrors,
    isSubmittingStore,
    handleOpenAddStore,
    handleOpenEditStore,
    handleSaveStore,
    showProductDrawer,
    setShowProductDrawer,
    editingProduct,
    prodName,
    setProdName,
    prodPrice,
    setProdPrice,
    prodCategory,
    setProdCategory,
    prodAvailable,
    setProdAvailable,
    prodDesc,
    setProdDesc,
    prodOrigPrice,
    setProdOrigPrice,
    prodImage,
    setProdImage,
    showProductAdvanced,
    setShowProductAdvanced,
    productErrors,
    setProductErrors,
    isSubmittingProduct,
    handleOpenAddProduct,
    handleOpenEditProduct,
    handleSaveProduct,
    deleteTarget,
    setDeleteTarget,
    isDeleting,
    handleHideInsteadOfDelete,
    handleConfirmFinalDelete,
  };
}
