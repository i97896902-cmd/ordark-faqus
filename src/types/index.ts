import type {
  DiscountLifecycleStatus,
  DiscountRule,
  DiscountScope,
  DiscountSummarySnapshot,
} from '../../shared/discounts';

export type {
  DiscountLifecycleStatus,
  DiscountRule,
  DiscountScope,
  DiscountSummarySnapshot,
};
export type Discount = DiscountRule;

export type UserRole = 'customer' | 'admin';

export interface Address {
  id: string;
  title: string; // e.g. "المنزل", "العمل"
  city: string;
  district: string;
  street: string;
  building?: string;
  details?: string;
  phone: string;
  isDefault?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  photoURL?: string;
  role: UserRole;
  addresses?: Address[];
  favoriteStoreIds?: string[];
  walletBalance?: number; // In EGP
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'deposit' | 'cashback' | 'payment' | 'refund';
  amount: number;
  description: string;
  orderId?: string;
  orderNumber?: string;
  createdAt: string;
}

export type StoreCategory =
  | 'restaurant'
  | 'cafe'
  | 'supermarket'
  | 'hypermarket'
  | 'bakery'
  | 'grocery'
  | 'pharmacy'
  | 'vegetables'
  | 'sweets'
  | 'other';

export type StoreStatus = 'active' | 'pending' | 'suspended';

export interface Store {
  id: string;
  name: string;
  arabicName?: string;
  description: string;
  category: StoreCategory;
  categoryNameAr: string;
  logo: string;
  coverImage: string;
  deliveryTimeMinutes: number; // e.g. 30
  deliveryFee: number; // in EGP
  minOrder: number;
  ratingScore: number; // e.g. 4.8 (out of 5)
  ratingCount: number;
  isOpen: boolean;
  workingHoursText?: string;
  ownerId?: string;
  ownerEmail?: string;
  phone: string;
  address: string;
  status: StoreStatus;
  commissionPercent?: number;
  featured?: boolean;
  tags?: string[];
  createdAt?: string;
}

export interface ProductOptionItem {
  id: string;
  name: string;
  price: number;
}

export interface ProductOptionGroup {
  id: string;
  name: string;
  required: boolean;
  maxSelect?: number;
  items: ProductOptionItem[];
}

export interface Product {
  id: string;
  storeId: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: string;
  image?: string;
  isAvailable: boolean;
  optionGroups?: ProductOptionGroup[];
  createdAt?: string;
}

export interface CartItem {
  id: string;
  product: Product;
  store?: {
    id: string;
    name: string;
    deliveryFee: number;
    minOrder?: number;
    logo?: string;
  };
  quantity: number;
  selectedOptions: {
    groupName: string;
    itemName: string;
    price: number;
  }[];
  customerNotes?: string;
  originalUnitPrice?: number;
  unitPrice: number;
  totalPrice: number;
  discountPercent?: number;
  discountSavingsPerUnit?: number;
  appliedDiscountId?: string;
  appliedDiscountTitle?: string;
}

export type PaymentMethod = 'cash_on_delivery';

export type PaymentMethodType = PaymentMethod;

export type PaymentStatus =
  | 'unpaid'          // غير مدفوع
  | 'under_review'    // قيد المراجعة
  | 'paid'            // مدفوع
  | 'rejected'        // مرفوض
  | 'refunded';       // مسترد

export type OrderStatus =
  | 'new'               // جديد
  | 'under_review'      // قيد المراجعة
  | 'accepted'          // مقبول
  | 'preparing'         // قيد التجهيز
  | 'out_for_delivery'  // خرج للتوصيل
  | 'delivered'         // تم التسليم
  | 'rejected'          // مرفوض
  | 'cancelled';        // ملغي

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  previousStatus?: OrderStatus;
  timestamp: string; // ISO string
  note?: string;
  actor?: 'customer' | 'admin' | 'store' | 'system';
}

export interface CustomerGpsLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  capturedAt: string;
  consentGranted: boolean;
}

export interface CustomerProfileRecord {
  phone: string; // Primary key: normalized Egyptian 11-digit mobile (01XXXXXXXXX)
  name: string;
  address: string;
  gpsLocation?: CustomerGpsLocation;
  locationConsentGranted: boolean;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
  lastOrderId?: string;
  lastOrderNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string; // e.g. ORDK-2026-9281
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress:
    | string
    | Address
    | {
        city: string;
        district: string;
        street: string;
        building?: string;
        details?: string;
        phone: string;
      };
  deliveryCoordinates?: CustomerGpsLocation;
  storeId: string;
  storeName: string;
  storePhone?: string;
  storeOwnerId?: string;
  isMultiStore?: boolean;
  storesList?: {
    id: string;
    name: string;
    itemsCount: number;
    deliveryFee: number;
  }[];
  items: {
    productId: string;
    productName: string;
    quantity: number;
    originalUnitPrice?: number;
    unitPrice: number;
    totalPrice: number;
    discountPercent?: number;
    discountAmount?: number;
    appliedDiscountId?: string;
    appliedDiscountTitle?: string;
    appliedDiscountScope?: DiscountScope;
    storeId?: string;
    storeName?: string;
    selectedOptionsSummary?: string;
    customerNotes?: string;
    product?: Product;
    selectedOptions?: {
      groupName: string;
      itemName: string;
      price: number;
    }[];
    notes?: string;
  }[];
  originalSubtotal?: number;
  subtotal: number;
  deliveryFee: number;
  deliveryFeeSetByAdmin?: boolean;
  promotionSavings?: number;
  discount: number;
  total: number;
  appliedDiscountsSummary?: DiscountSummarySnapshot[];
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  cashbackEarned?: number;
  cashbackAmount?: number;
  cashbackRewarded?: boolean;
  status: OrderStatus;
  statusNotes?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  adminModified?: boolean;
  adminModificationNotes?: string;
  notes?: string;
  rejectionReason?: string;
  estimatedDeliveryTime?: string;
  deliveryPin?: string; // 4-digit PIN for confirming delivery
  deliveryPinHash?: string; // Safe hash for delivery PIN verification
  deliveryPinVerified?: boolean;
  deliveryPinVerifiedAt?: string;
  isCustomErrand?: boolean;
  pickupAddressText?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderReview {
  id: string; // Same as orderId to guarantee at most one review per order
  orderId: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  customerId: string;
  customerDisplayName: string;
  rating: number; // 1 to 5
  productRating?: number; // 1 to 5
  deliveryRating?: number; // 1 to 5
  serviceRating?: number; // 1 to 5
  comment?: string;
  isHidden: boolean;
  hiddenReason?: string;
  hiddenBy?: string;
  hiddenAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HeroSlideConfig {
  id: string;
  titlePrefix: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  image?: string;
  mobileImage?: string;
  linkUrl?: string;
  order?: number;
  storagePath?: string;
  mobileStoragePath?: string;
  offerCode?: string;
  showOverlayText?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlatformSettings {
  vodafoneCashNumber?: string;
  instaPayAccount?: string;
  orangeCashNumber?: string;
  etisalatCashNumber?: string;
  wePayNumber?: string;
  walletRecipientName?: string;
  walletInstructions?: string;
  complaintsContactName?: string;
  complaintsPhone?: string;
  whatsappConfirmationTemplate?: string;
  deliveryBaseFee?: number | null;
  platformOpen?: boolean;
  heroSlides?: HeroSlideConfig[];
  updatedAt?: string;
}

export interface PartnerApplication {
  id: string;
  type: 'store';
  name: string;
  phone: string;
  area: string;
  storeCategory?: StoreCategory;
  commercialRegistration?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface Offer {
  id: string;
  title: string;
  description: string;
  code: string;
  discountType?: 'percentage' | 'fixed' | 'free_delivery';
  value?: number;
  discountPercent: number;
  maxDiscount: number;
  minOrder: number;
  bannerImage: string;
  badgeText?: string;
  isActive: boolean;
  expiresAt?: string;
}
