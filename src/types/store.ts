export type ProductSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'Refunded';

export type PaymentMethod = 'UPI' | 'Card' | 'Net Banking' | 'COD';

export type PaymentStatus =
  | 'Pending'
  | 'Paid'
  | 'Paid (Simulated)'
  | 'COD - Payable on Delivery'
  | 'Failed'
  | 'Failed (Simulated)'
  | 'Refunded'
  | 'Refunded (Simulated)'
  | 'Partially Refunded';

export interface ThemeColors {
  bg: string;
  primary: string;
  deep: string;
  accent: string;
  card: string;
  soft?: string;
  gold?: string;
}

export interface AnnouncementItem {
  id: string;
  text: string;
  link?: string;
}

export interface StoreSettings {
  brandName: string;
  tagline: string;
  logoText: string;
  logoUrl?: string;
  faviconUrl?: string;
  description: string;
  contactPhone: string;
  whatsappNumber: string;
  contactEmail: string;
  address: string;
  gstinPlaceholder: string;
  gstRatePercent?: number;
  hsnPlaceholder?: string;
  currencySymbol: string;
  shippingCharge: number;
  freeShippingThreshold: number;
  estimatedDeliveryText: string;
  serviceableLocations?: string;
  shippingRules?: string;
  returnWindowDays: number;
  codEnabled: boolean;
  onlinePaymentsEnabled: boolean;
  paymentMethods?: {
    upi: boolean;
    card: boolean;
    netBanking: boolean;
    cod: boolean;
  };
  storeAvailable?: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  seoTitle?: string;
  seoDescription?: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    pinterest?: string;
  };
  footerNote?: string;
  lowStockMessageThreshold?: number;
  freeShippingLabel?: string;
  taxNote?: string;
  introEnabled?: boolean;
  announcements: AnnouncementItem[];
  colors: ThemeColors;
  updatedAt: string;
}

export interface Section {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  banner: string;
  displayOrder: number;
  enabled: boolean;
  collectionCount?: number;
  collections?: Category[];
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  sectionId?: string | null;
  sectionSlug?: string | null;
  sectionName?: string | null;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  tileImage: string;
  bannerImage: string;
  displayOrder: number;
  subcategories: string[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductColour {
  name: string;
  hex: string;
  images: string[];
}

export interface ProductVariant {
  sku: string;
  size: ProductSize;
  colour: string;
  stock: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  author: string;
  rating: number;
  title: string;
  comment: string;
  date: string;
  verified: boolean;
  status: 'approved' | 'pending' | 'rejected';
}

export interface SizeChartRow {
  size: ProductSize;
  label: string;
  chestOrBust: string;
  waist: string;
  length: string;
  ageOrFitNote: string;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  productCode?: string | null;
  totalStock?: number;
  name: string;
  shortTagline: string;
  description: string;
  categoryId: string;
  categorySlug?: string | null;
  categoryName?: string | null;
  sectionId?: string | null;
  sectionSlug?: string | null;
  sectionName?: string | null;
  subcategory: string;
  originalPrice: number;
  sellingPrice: number;
  discountPercent: number;
  fabric: string;
  fitType: string;
  careInstructions: string;
  specifications: { label: string; value: string }[];
  sizeChart: SizeChartRow[];
  sizeChartImage?: string;
  sizeLabels?: Partial<Record<ProductSize, string>>;
  colours: ProductColour[];
  sizes: ProductSize[];
  variants: ProductVariant[];
  reviews: ProductReview[];
  ratingAvg: number;
  popularityScore: number;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HeroBanner {
  id: string;
  eyebrow: string;
  heading: string;
  offerText: string;
  ctaText: string;
  ctaLink: string;
  image: string;
  displayOrder: number;
  enabled: boolean;
}

export interface CollectionTile {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  image: string;
  pairGroup: 1 | 2;
}

export interface Testimonial {
  id: string;
  author: string;
  location: string;
  productName: string;
  rating: number;
  quote: string;
}

export interface InstagramPost {
  id: string;
  image: string;
  caption: string;
  handle: string;
  link: string;
}

export interface HomeContent {
  brandIntroHeading: string;
  brandIntroText: string;
  newArrivalsHeading?: string;
  newArrivalsSubheading?: string;
  bestSellersHeading?: string;
  bestSellersSubheading?: string;
  twinningHeading?: string;
  twinningSubheading?: string;
  lifestyleStripImage: string;
  lifestyleStripHeading: string;
  lifestyleStripSubtext: string;
  collectionTiles: CollectionTile[];
  testimonials: Testimonial[];
  instagramPosts: InstagramPost[];
}

export interface TieredOfferRule {
  minQty: number;
  discountPercent: number;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  type: 'percentage' | 'fixed' | 'bogo' | 'tiered';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
  usageLimit: number;
  usedCount: number;
  startDate: string;
  expiryDate: string;
  firstOrderOnly: boolean;
  applicableCategoryIds?: string[];
  applicableProductIds?: string[];
  tieredRules?: TieredOfferRule[];
  showOnProductPage?: boolean;
  showInAnnouncementBar?: boolean;
  enabled: boolean;
}

export interface CouponValidationResult {
  valid: boolean;
  coupon?: Coupon;
  discountAmount: number;
  message: string;
}

export interface AddressFields {
  id?: string;
  label?: string;
  fullName: string;
  mobile: string;
  houseFlat: string;
  streetArea: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  country: string;
  formatted: string;
  isDefault?: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  variantSku: string;
  name: string;
  slug: string;
  image: string;
  size: ProductSize;
  colour: string;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  variantSku: string;
  name: string;
  image: string;
  size: ProductSize;
  colour: string;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderTimelineStep {
  status: OrderStatus;
  title: string;
  description: string;
  timestamp: string;
  completed: boolean;
}

export interface ReturnExchangeRequest {
  id: string;
  type: 'Return' | 'Size Exchange' | 'Product Exchange';
  reason: string;
  notes?: string;
  status:
    | 'Requested'
    | 'Approved'
    | 'Rejected'
    | 'Pickup Scheduled'
    | 'Received'
    | 'Refunded'
    | 'Exchanged';
  requestedAt: string;
  updatedAt?: string;
  adminNote?: string;
  reversePickupCourier?: string;
  reversePickupAwb?: string;
  refundAmount?: number;
  history?: { status: string; note?: string; timestamp: string }[];
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  updatedAt: string;
  customerId?: string;
  customer: {
    name: string;
    mobile: string;
    email: string;
  };
  shippingAddress: AddressFields;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingCharge: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionId?: string;
  refundDetails?: {
    amount: number;
    reason: string;
    refundedAt: string;
  };
  status: OrderStatus;
  cancellationReason?: string;
  rejectionReason?: string;
  isSimulated?: boolean;
  tracking: {
    courierName: string;
    awbNumber: string;
    pickupStatus: string;
    pickupScheduledAt?: string;
    labelGeneratedAt?: string;
    estimatedDelivery: string;
    timeline: OrderTimelineStep[];
  };
  returnRequest?: ReturnExchangeRequest;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  mobile: string;
  addresses: AddressFields[];
  active?: boolean;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  displayOrder: number;
}

export interface PolicyPage {
  slug: string;
  title: string;
  lastUpdated: string;
  sections: { heading: string; body: string }[];
}

export interface ContactEnquiry {
  id: string;
  name: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
  status: 'New' | 'Replied' | 'Closed';
  internalNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BackInStockRequest {
  id: string;
  productId: string;
  productName: string;
  size: ProductSize;
  colour: string;
  emailOrMobile: string;
  status?: 'New' | 'Replied' | 'Closed';
  internalNote?: string;
  createdAt: string;
}

export interface ProductFilterParams {
  sectionSlug?: string;
  categorySlug?: string;
  subcategory?: string;
  search?: string;
  inStockOnly?: boolean;
  outOfStockOnly?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sizes?: ProductSize[];
  colours?: string[];
  tag?: 'new' | 'bestseller' | 'featured' | 'trending' | 'sale';
  sortBy?: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'popularity';
  includeDisabled?: boolean;
}

export type AdminModuleKey =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'offers'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'shipping'
  | 'reviews'
  | 'content'
  | 'reports'
  | 'enquiries'
  | 'settings';

export type AdminPermissionLevel = 'none' | 'view' | 'edit';

export type AdminRole = 'owner' | 'staff';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  password: string;
  active: boolean;
  permissions: Record<AdminModuleKey, AdminPermissionLevel>;
  createdAt: string;
}

export interface AdminSession {
  userId: string;
  name: string;
  email: string;
  role: AdminRole;
  loggedInAt: string;
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  userName: string;
  userRole: AdminRole;
  module: AdminModuleKey;
  action: string;
  itemChanged: string;
  details?: string;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Server-priced cart (returned by /api/v1/cart*). The browser never sends prices.
// ---------------------------------------------------------------------------

export type CartItemIssue = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'EXCEEDS_STOCK';

export interface PricedCartItem extends CartItem {
  lineTotal: number;
  availableStock: number;
  issue: CartItemIssue | null;
}

export interface CartQuote {
  items: PricedCartItem[];
  itemCount: number;
  subtotal: number;
  offer: {
    code: string;
    title: string;
    type: 'bogo' | 'tiered';
    discountPercent: number;
    discountAmount: number;
  } | null;
  coupon: { code: string; title: string; discountAmount: number; message: string } | null;
  couponCode: string | null;
  couponError: string | null;
  couponRemoved?: boolean;
  discountSource: 'coupon' | 'offer' | null;
  discount: number;
  discountedSubtotal: number;
  shippingCharge: number;
  freeShippingThreshold: number;
  amountForFreeShipping: number;
  freeShippingUnlocked: boolean;
  freeShippingProgressPct: number;
  total: number;
  hasStockIssue: boolean;
  estimatedDeliveryText: string;
}
