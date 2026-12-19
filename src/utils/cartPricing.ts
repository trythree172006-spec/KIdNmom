import type { CartItem, Coupon, HeroBanner, Product, StoreSettings } from '@/types/store';

export const INDIAN_STATES: string[] = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export function getVariantStockForCartItem(
  products: Product[],
  item: CartItem
): { availableStock: number; productExists: boolean; productEnabled: boolean } {
  const product = products.find((p) => p.id === item.productId);
  if (!product) {
    return { availableStock: 0, productExists: false, productEnabled: false };
  }
  const variant = product.variants.find((v) => v.sku === item.variantSku);
  return {
    availableStock: variant ? Math.max(0, variant.stock) : 0,
    productExists: true,
    productEnabled: product.enabled,
  };
}

export interface BundleOfferDetection {
  existsInData: boolean;
  code: string;
  label: string;
  discountPercent: number;
  discountAmount: number;
  source: 'coupon' | 'announcement' | 'banner';
}

function isOfferCurrentlyActive(c: Coupon): boolean {
  if (!c.enabled) return false;
  const now = Date.now();
  const start = new Date(c.startDate).getTime();
  const expiry = new Date(c.expiryDate).getTime();
  return now >= start && now <= expiry && c.usedCount < c.usageLimit;
}

/**
 * Evaluates active tiered offers (e.g. Buy 2 get 10%, Buy 3 get 15%) and
 * Buy 1 Get 1 (product-wise or category-wise) rules from live service data.
 */
export function detectTieredBundleOffer(
  coupons: Coupon[],
  settings: StoreSettings | null,
  banners: HeroBanner[],
  totalQty: number,
  subtotal: number,
  cartItems?: CartItem[],
  products?: Product[]
): BundleOfferDetection | null {
  const bundlePattern = /buy\s*2.*10%|buy\s*3.*15%|bogo/i;
  let best: BundleOfferDetection | null = null;

  // 1. Evaluate active Tiered Offers
  for (const c of coupons) {
    if (!isOfferCurrentlyActive(c)) continue;
    if (c.type === 'tiered' || (c.type !== 'bogo' && bundlePattern.test(`${c.title} ${c.description}`))) {
      const rules =
        c.tieredRules && c.tieredRules.length > 0
          ? [...c.tieredRules].sort((a, b) => b.minQty - a.minQty)
          : [
              { minQty: 3, discountPercent: 15 },
              { minQty: 2, discountPercent: 10 },
            ];
      const matched = rules.find((r) => totalQty >= r.minQty);
      const discountPercent = matched ? matched.discountPercent : 0;
      const discountAmount = Math.round((subtotal * discountPercent) / 100);
      const candidate: BundleOfferDetection = {
        existsInData: true,
        code: c.code,
        label: c.title || c.description,
        discountPercent,
        discountAmount,
        source: 'coupon',
      };
      if (!best || candidate.discountAmount > best.discountAmount) {
        best = candidate;
      }
    }
  }

  // 2. Evaluate active Buy 1 Get 1 (product-wise, category-wise, or storewide)
  for (const c of coupons) {
    if (!isOfferCurrentlyActive(c) || c.type !== 'bogo') continue;
    if (!cartItems || cartItems.length === 0) {
      if (!best) {
        best = {
          existsInData: true,
          code: c.code,
          label: c.title || c.description,
          discountPercent: 0,
          discountAmount: 0,
          source: 'coupon',
        };
      }
      continue;
    }

    const hasProdScope = Boolean(c.applicableProductIds && c.applicableProductIds.length > 0);
    const hasCatScope = Boolean(c.applicableCategoryIds && c.applicableCategoryIds.length > 0);

    const eligiblePrices: number[] = [];
    for (const item of cartItems) {
      const prod = products?.find((p) => p.id === item.productId);
      const matchesProd = hasProdScope && c.applicableProductIds!.includes(item.productId);
      const matchesCat =
        hasCatScope && prod ? c.applicableCategoryIds!.includes(prod.categoryId) : false;
      const isEligible =
        (!hasProdScope && !hasCatScope) || matchesProd || matchesCat;
      if (isEligible) {
        for (let q = 0; q < item.quantity; q++) {
          eligiblePrices.push(item.unitPrice);
        }
      }
    }

    eligiblePrices.sort((a, b) => a - b);
    const freeCount = Math.floor(eligiblePrices.length / 2);
    const discountAmount = eligiblePrices
      .slice(0, freeCount)
      .reduce((sum, price) => sum + price, 0);

    if (eligiblePrices.length > 0) {
      const candidate: BundleOfferDetection = {
        existsInData: true,
        code: c.code,
        label: c.title || c.description,
        discountPercent: subtotal > 0 ? Math.round((discountAmount / subtotal) * 100) : 0,
        discountAmount,
        source: 'coupon',
      };
      if (!best || candidate.discountAmount > best.discountAmount) {
        best = candidate;
      }
    }
  }

  if (best) return best;

  const matchingAnnouncement = settings?.announcements?.find((a) =>
    bundlePattern.test(a.text)
  );
  if (matchingAnnouncement) {
    const discountPercent = totalQty >= 3 ? 15 : totalQty >= 2 ? 10 : 0;
    return {
      existsInData: true,
      code: 'BUNDLE-AUTO',
      label: matchingAnnouncement.text,
      discountPercent,
      discountAmount: Math.round((subtotal * discountPercent) / 100),
      source: 'announcement',
    };
  }

  const matchingBanner = banners.find(
    (b) => b.enabled && (bundlePattern.test(b.offerText) || bundlePattern.test(b.heading))
  );
  if (matchingBanner) {
    const discountPercent = totalQty >= 3 ? 15 : totalQty >= 2 ? 10 : 0;
    return {
      existsInData: true,
      code: 'BUNDLE-AUTO',
      label: matchingBanner.offerText,
      discountPercent,
      discountAmount: Math.round((subtotal * discountPercent) / 100),
      source: 'banner',
    };
  }

  return null;
}

export interface CartTotalsSummary {
  subtotal: number;
  discount: number;
  discountedSubtotal: number;
  freeShippingThreshold: number;
  amountForFreeShipping: number;
  freeShippingUnlocked: boolean;
  freeShippingProgressPct: number;
  shippingCharge: number;
  total: number;
}

export function computeCartTotals(
  subtotal: number,
  discount: number,
  settings: StoreSettings | null
): CartTotalsSummary {
  const threshold = settings?.freeShippingThreshold ?? 1499;
  const baseShipping = settings?.shippingCharge ?? 99;
  const clampedDiscount = Math.min(subtotal, Math.max(0, discount));
  const discountedSubtotal = Math.max(0, subtotal - clampedDiscount);
  const freeShippingUnlocked = subtotal > 0 && discountedSubtotal >= threshold;
  const amountForFreeShipping = Math.max(0, threshold - discountedSubtotal);
  const shippingCharge =
    subtotal <= 0 ? 0 : freeShippingUnlocked ? 0 : baseShipping;
  const freeShippingProgressPct =
    threshold > 0 ? Math.min(100, Math.round((discountedSubtotal / threshold) * 100)) : 100;

  return {
    subtotal,
    discount: clampedDiscount,
    discountedSubtotal,
    freeShippingThreshold: threshold,
    amountForFreeShipping,
    freeShippingUnlocked,
    freeShippingProgressPct,
    shippingCharge,
    total: discountedSubtotal + shippingCharge,
  };
}
