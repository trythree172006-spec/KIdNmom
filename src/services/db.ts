import { DEFAULT_HERO_BANNERS, DEFAULT_HOME_CONTENT } from '@/data/banners';
import { DEFAULT_FAQS, DEFAULT_POLICY_PAGES } from '@/data/pages';
import { DEFAULT_STORE_SETTINGS } from '@/data/settings';

const PREFIX = 'knm_demo_v2_';

export const STORE_KEYS = {
  seedVersion: `${PREFIX}seeded`,
  settings: `${PREFIX}settings`,
  categories: `${PREFIX}categories`,
  products: `${PREFIX}products`,
  banners: `${PREFIX}banners`,
  homeContent: `${PREFIX}home_content`,
  coupons: `${PREFIX}coupons`,
  orders: `${PREFIX}orders`,
  faqs: `${PREFIX}faqs`,
  policies: `${PREFIX}policies`,
  cart: `${PREFIX}cart`,
  wishlist: `${PREFIX}wishlist`,
  recentlyViewed: `${PREFIX}recently_viewed`,
  customer: `${PREFIX}customer`,
  enquiries: `${PREFIX}enquiries`,
  newsletter: `${PREFIX}newsletter`,
  backInStock: `${PREFIX}back_in_stock`,
  adminUsers: `${PREFIX}admin_users`,
  adminSession: `${PREFIX}admin_session`,
  activityLogs: `${PREFIX}activity_logs`,
} as const;

export const STORE_UPDATED_EVENT = 'knm:store-updated';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function emitStoreUpdate(key: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORE_UPDATED_EVENT, { detail: { key } }));
  }
}

export function seedStoreIfNeeded(forceReset = false): void {
  if (typeof window === 'undefined') return;

  const alreadySeeded = window.localStorage.getItem(STORE_KEYS.seedVersion);
  if (alreadySeeded === '1' && !forceReset) return;

  const defaults: Array<[string, unknown]> = [
    [STORE_KEYS.settings, DEFAULT_STORE_SETTINGS],
    [STORE_KEYS.banners, DEFAULT_HERO_BANNERS],
    [STORE_KEYS.homeContent, DEFAULT_HOME_CONTENT],
    [STORE_KEYS.faqs, DEFAULT_FAQS],
    [STORE_KEYS.policies, DEFAULT_POLICY_PAGES],
  ];

  for (const [key, value] of defaults) {
    if (forceReset || window.localStorage.getItem(key) === null) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  }

  if (forceReset) {
    window.localStorage.removeItem(STORE_KEYS.cart);
    window.localStorage.removeItem(STORE_KEYS.wishlist);
    window.localStorage.removeItem(STORE_KEYS.recentlyViewed);
    window.localStorage.removeItem(STORE_KEYS.customer);
    window.localStorage.removeItem(STORE_KEYS.enquiries);
    window.localStorage.removeItem(STORE_KEYS.backInStock);
    window.localStorage.removeItem(STORE_KEYS.activityLogs);
  }

  window.localStorage.setItem(STORE_KEYS.seedVersion, '1');
  if (forceReset) {
    emitStoreUpdate('reset');
  }
}

export function readStore<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return clone(fallback);
  seedStoreIfNeeded(false);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      window.localStorage.setItem(key, JSON.stringify(fallback));
      return clone(fallback);
    }
    return JSON.parse(raw) as T;
  } catch {
    return clone(fallback);
  }
}

export function writeStore<T>(key: string, value: T): T {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      const isQuotaError =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
      if (isQuotaError) {
        throw new Error(
          'Browser storage is full (localStorage quota exceeded). Remove older uploaded images or reset demo data before saving.'
        );
      }
      throw err;
    }
    emitStoreUpdate(key);
  }
  return clone(value);
}

export async function asyncResult<T>(value: T): Promise<T> {
  return Promise.resolve(value);
}
