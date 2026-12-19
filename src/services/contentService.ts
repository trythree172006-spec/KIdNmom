import { apiDelete, ApiError, apiGet, apiPatch, apiPost, apiPut } from '@/api/client';
import { DEFAULT_HERO_BANNERS, DEFAULT_HOME_CONTENT } from '@/data/banners';
import { DEFAULT_FAQS, DEFAULT_POLICY_PAGES } from '@/data/pages';
import { DEFAULT_STORE_SETTINGS } from '@/data/settings';
import type {
  Coupon,
  CouponValidationResult,
  FaqItem,
  HeroBanner,
  HomeContent,
  PolicyPage,
  StoreSettings,
} from '@/types/store';
import { asyncResult, emitStoreUpdate, readStore, STORE_KEYS, writeStore } from './db';

export interface ShippingSettingsData {
  shippingCharge: number;
  freeShippingThreshold: number;
  estimatedDeliveryText: string;
  serviceableLocations: string;
  shippingRules: string;
}

export async function getShippingSettings(): Promise<ShippingSettingsData> {
  const res = await apiGet<{ shipping: ShippingSettingsData }>('/shipping-settings');
  return res.shipping;
}

export async function updateShippingSettings(
  patch: Partial<ShippingSettingsData>
): Promise<ShippingSettingsData> {
  const res = await apiPut<{ shipping: ShippingSettingsData }>('/admin/shipping/settings', patch);
  emitStoreUpdate(STORE_KEYS.settings);
  return res.shipping;
}

export async function getSettings(): Promise<StoreSettings> {
  const local = readStore<StoreSettings>(STORE_KEYS.settings, DEFAULT_STORE_SETTINGS);
  try {
    const shipping = await getShippingSettings();
    return {
      ...local,
      shippingCharge: shipping.shippingCharge,
      freeShippingThreshold: shipping.freeShippingThreshold,
      estimatedDeliveryText: shipping.estimatedDeliveryText || local.estimatedDeliveryText,
      serviceableLocations: shipping.serviceableLocations || local.serviceableLocations,
      shippingRules: shipping.shippingRules || local.shippingRules,
    };
  } catch {
    return local;
  }
}

export async function updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  const current = await getSettings();
  const updated: StoreSettings = {
    ...current,
    ...patch,
    colors: {
      ...current.colors,
      ...(patch.colors ?? {}),
    },
    socialLinks: {
      ...current.socialLinks,
      ...(patch.socialLinks ?? {}),
    },
    updatedAt: new Date().toISOString(),
  };
  return asyncResult(writeStore(STORE_KEYS.settings, updated));
}

export async function getBanners(includeDisabled = false): Promise<HeroBanner[]> {
  const banners = readStore<HeroBanner[]>(STORE_KEYS.banners, DEFAULT_HERO_BANNERS);
  const filtered = includeDisabled ? banners : banners.filter((b) => b.enabled);
  return asyncResult([...filtered].sort((a, b) => a.displayOrder - b.displayOrder));
}

export async function createBanner(input: Omit<HeroBanner, 'id'>): Promise<HeroBanner> {
  const banners = readStore<HeroBanner[]>(STORE_KEYS.banners, DEFAULT_HERO_BANNERS);
  const created: HeroBanner = { ...input, id: `hero-${Date.now()}` };
  writeStore(STORE_KEYS.banners, [...banners, created]);
  return asyncResult(created);
}

export async function updateBanner(id: string, patch: Partial<HeroBanner>): Promise<HeroBanner> {
  const banners = readStore<HeroBanner[]>(STORE_KEYS.banners, DEFAULT_HERO_BANNERS);
  const idx = banners.findIndex((b) => b.id === id);
  if (idx === -1) throw new Error(`Banner not found: ${id}`);
  const updated: HeroBanner = { ...banners[idx], ...patch, id };
  const next = [...banners];
  next[idx] = updated;
  writeStore(STORE_KEYS.banners, next);
  return asyncResult(updated);
}

export async function deleteBanner(id: string): Promise<void> {
  const banners = readStore<HeroBanner[]>(STORE_KEYS.banners, DEFAULT_HERO_BANNERS);
  writeStore(
    STORE_KEYS.banners,
    banners.filter((b) => b.id !== id)
  );
  return asyncResult(undefined);
}

export async function saveBannersOrder(orderedBanners: HeroBanner[]): Promise<HeroBanner[]> {
  const reindexed = orderedBanners.map((b, idx) => ({ ...b, displayOrder: idx + 1 }));
  return asyncResult(writeStore(STORE_KEYS.banners, reindexed));
}

export async function getHomeContent(): Promise<HomeContent> {
  return asyncResult(readStore<HomeContent>(STORE_KEYS.homeContent, DEFAULT_HOME_CONTENT));
}

export async function updateHomeContent(patch: Partial<HomeContent>): Promise<HomeContent> {
  const current = await getHomeContent();
  return asyncResult(writeStore(STORE_KEYS.homeContent, { ...current, ...patch }));
}

export async function getCoupons(includeDisabled = false): Promise<Coupon[]> {
  if (includeDisabled) {
    try {
      const res = await apiGet<{ offers: Coupon[] }>('/admin/offers');
      return res.offers;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        const pub = await apiGet<{ offers: Coupon[] }>('/offers');
        return pub.offers;
      }
      throw err;
    }
  }
  const res = await apiGet<{ offers: Coupon[] }>('/offers');
  return res.offers;
}

export async function createCoupon(input: Omit<Coupon, 'id'>): Promise<Coupon> {
  const res = await apiPost<{ offer: Coupon }>('/admin/offers', input);
  emitStoreUpdate(STORE_KEYS.coupons);
  return res.offer;
}

export async function updateCoupon(id: string, patch: Partial<Coupon>): Promise<Coupon> {
  const isFullUpdate = 'code' in patch && 'type' in patch && 'startDate' in patch;
  const path = `/admin/offers/${encodeURIComponent(id)}`;
  const res = isFullUpdate
    ? await apiPut<{ offer: Coupon }>(path, patch)
    : await apiPatch<{ offer: Coupon }>(path, patch);
  emitStoreUpdate(STORE_KEYS.coupons);
  return res.offer;
}

export async function deleteCoupon(id: string): Promise<void> {
  await apiDelete<{ deleted: boolean }>(`/admin/offers/${encodeURIComponent(id)}`);
  emitStoreUpdate(STORE_KEYS.coupons);
}

export async function validateCoupon(
  rawCode: string,
  _subtotal?: number,
  _options?: { isFirstOrder?: boolean }
): Promise<CouponValidationResult> {
  return apiPost<CouponValidationResult>('/offers/validate', {
    code: rawCode.trim().toUpperCase(),
  });
}

export async function getFaqs(): Promise<FaqItem[]> {
  const faqs = readStore<FaqItem[]>(STORE_KEYS.faqs, DEFAULT_FAQS);
  return asyncResult([...faqs].sort((a, b) => a.displayOrder - b.displayOrder));
}

export async function saveFaqs(faqs: FaqItem[]): Promise<FaqItem[]> {
  const normalized = faqs.map((f, idx) => ({ ...f, displayOrder: idx + 1 }));
  return asyncResult(writeStore(STORE_KEYS.faqs, normalized));
}

export async function getPolicyPage(slug: string): Promise<PolicyPage | null> {
  const pages = readStore<Record<string, PolicyPage>>(STORE_KEYS.policies, DEFAULT_POLICY_PAGES);
  return asyncResult(pages[slug] ?? null);
}

export async function updatePolicyPage(
  slug: string,
  patch: Partial<PolicyPage>
): Promise<PolicyPage> {
  const pages = readStore<Record<string, PolicyPage>>(STORE_KEYS.policies, DEFAULT_POLICY_PAGES);
  const existing = pages[slug] ?? {
    slug,
    title: slug,
    lastUpdated: new Date().toISOString().slice(0, 10),
    sections: [],
  };
  const updated: PolicyPage = {
    ...existing,
    ...patch,
    slug,
    lastUpdated: new Date().toISOString().slice(0, 10),
  };
  writeStore(STORE_KEYS.policies, { ...pages, [slug]: updated });
  return asyncResult(updated);
}
