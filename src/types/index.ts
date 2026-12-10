export type UserRole = 'customer' | 'admin' | 'courier' | 'courier_leader';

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
  courierId?: string;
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
  unitPrice: number;
  totalPrice: number;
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

export interface CourierLiveTrack {
  name: string;
  phone: string;
  avatar?: string;
  vehicle: string; // e.g. "فيسبا هيرو حمراء"
  currentZone: string; // e.g. "شارع الدروس، بجوار صيدلية الإيمان"
  estimatedMinutesRemaining: number;
  latitude: number;
  longitude: number;
  lastUpdated?: string;
  isLiveGps?: boolean;
}

export type CourierStatus = 'available' | 'busy' | 'offline';

export type CourierDocumentStatus = 'missing' | 'pending' | 'uploaded' | 'verified';

export interface CourierDocuments {
  licenseNumber?: string;
  licenseImage?: string;
  licenseStatus?: CourierDocumentStatus;
  nationalIdNumber?: string;
  nationalIdImage?: string;
  nationalIdStatus?: CourierDocumentStatus;
  verifiedAt?: string;
}

export interface CourierCashSettlement {
  id: string;
  amount: number;
  settledAt: string;
  note?: string;
  recordedBy?: string;
}

export interface DeliveryCourier {
  id: string;
  code: string; // Numeric captain code e.g. "101"
  accessCode?: string; // 4-6 digit login code set by Admin
  accessCodeHash?: string; // Safe hash stored in registry
  name: string;
  phone: string;
  email?: string; // Optional Google email address for courier login binding
  isLeader?: boolean; // Appointed by Admin as Courier Leader (قائد المناديب) who can see all couriers' locations
  avatar?: string;
  vehicleType: 'motorcycle' | 'scooter' | 'bicycle' | 'car';
  vehicleDescription: string; // e.g. "موتوسيكل هوجان 250 أسود"
  plateNumber?: string;
  status: CourierStatus;
  currentZone: string;
  latitude: number;
  longitude: number;
  speedKmh?: number;
  accuracyMeters?: number;
  isLiveGpsActive: boolean;
  activeOrderId?: string;
  activeOrderNumber?: string;
  completedDeliveriesCount: number;
  totalEarnings: number;
  settledCashAmount?: number;
  cashSettlements?: CourierCashSettlement[];
  lastSettlementAt?: string;
  platformCommissionPercent?: number;
  notificationSoundEnabled?: boolean;
  autoGpsEnabled?: boolean;
  documents?: CourierDocuments;
  rating: number;
  ratingCount?: number;
  lastLocationUpdate: string;
  createdAt: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  previousStatus?: OrderStatus;
  timestamp: string; // ISO string
  note?: string;
  actor?: 'customer' | 'admin' | 'store' | 'courier' | 'system';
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
    unitPrice: number;
    totalPrice: number;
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
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  cashbackEarned?: number;
  cashbackAmount?: number;
  cashbackRewarded?: boolean;
  courierTrack?: CourierLiveTrack;
  status: OrderStatus;
  statusNotes?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  adminModified?: boolean;
  adminModificationNotes?: string;
  notes?: string;
  rejectionReason?: string;
  estimatedDeliveryTime?: string;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  deliveryPin?: string; // 4-digit PIN for confirming delivery (local/customer view only)
  deliveryPinHash?: string; // Safe hash for courier verification
  deliveryPinVerified?: boolean;
  deliveryPinVerifiedAt?: string;
  rejectedCourierIds?: string[];
  isCustomErrand?: boolean;
  pickupAddressText?: string;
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
  offerCode?: string;
  isActive?: boolean;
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
  deliveryBaseFee?: number | null;
  platformOpen?: boolean;
  heroSlides?: HeroSlideConfig[];
  updatedAt?: string;
}

export interface PartnerApplication {
  id: string;
  type: 'store' | 'courier';
  name: string;
  phone: string;
  area: string;
  vehicleType?: 'motorcycle' | 'scooter' | 'bicycle' | 'car';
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
