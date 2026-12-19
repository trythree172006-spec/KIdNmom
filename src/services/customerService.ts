import type {
  AddressFields,
  BackInStockRequest,
  ContactEnquiry,
  CustomerProfile,
  Order,
  ProductSize,
} from '@/types/store';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, setCsrfToken } from '@/api/client';
import { DEFAULT_ORDERS } from '@/data/orders';
import {
  asyncResult,
  emitStoreUpdate,
  readStore,
  seedStoreIfNeeded,
  STORE_KEYS,
  writeStore,
} from './db';

const ACCOUNTS_KEY = 'knm_demo_v2_accounts';

interface StoredDemoAccount {
  profile: CustomerProfile;
  password: string;
}

const DEMO_DEFAULT_CUSTOMER: CustomerProfile = {
  id: 'cust-demo-1',
  name: 'Sample Customer One',
  email: 'demo.customer@example.com',
  mobile: '9876543210',
  createdAt: '2026-11-15T10:00:00.000Z',
  addresses: [
    {
      id: 'addr-demo-1',
      label: 'Home',
      fullName: 'Sample Customer One',
      mobile: '9876543210',
      houseFlat: 'Flat 402, Blossom Heights',
      streetArea: '12th Main Road, Indiranagar',
      landmark: 'Near Sample Park',
      city: 'Bengaluru',
      district: 'Bengaluru Urban',
      state: 'Karnataka',
      pinCode: '560038',
      country: 'India',
      formatted:
        'Flat 402, Blossom Heights, 12th Main Road, Indiranagar, Near Sample Park, Bengaluru, Bengaluru Urban, Karnataka - 560038, India',
      isDefault: true,
    },
  ],
};

function readDemoAccounts(): StoredDemoAccount[] {
  const defaultList: StoredDemoAccount[] = [
    { profile: DEMO_DEFAULT_CUSTOMER, password: 'demo123' },
  ];
  const accounts = readStore<StoredDemoAccount[]>(ACCOUNTS_KEY, defaultList);
  const normalized = accounts.map((a) => ({
    ...a,
    profile: { ...a.profile, active: a.profile.active !== false },
  }));
  if (!normalized.some((a) => a.profile.id === DEMO_DEFAULT_CUSTOMER.id)) {
    return [
      { profile: { ...DEMO_DEFAULT_CUSTOMER, active: true }, password: 'demo123' },
      ...normalized,
    ];
  }
  return normalized;
}

function writeDemoAccounts(accounts: StoredDemoAccount[]): void {
  writeStore(ACCOUNTS_KEY, accounts);
}

export async function getRecentlyViewed(): Promise<string[]> {
  return asyncResult(readStore<string[]>(STORE_KEYS.recentlyViewed, []));
}

export async function addRecentlyViewed(productId: string): Promise<string[]> {
  const current = await getRecentlyViewed();
  const next = [productId, ...current.filter((id) => id !== productId)].slice(0, 8);
  return asyncResult(writeStore(STORE_KEYS.recentlyViewed, next));
}

export async function getCurrentCustomer(): Promise<CustomerProfile | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await apiGet<{ customer: CustomerProfile | null; csrfToken?: string }>('/auth/me');
    if (res.csrfToken) {
      setCsrfToken('customer', res.csrfToken);
    }
    return res.customer ?? null;
  } catch {
    return null;
  }
}

export async function loginCustomer(
  emailOrMobile: string,
  password?: string
): Promise<CustomerProfile> {
  const res = await apiPost<{ customer: CustomerProfile; csrfToken: string }>('/auth/login', {
    emailOrMobile: emailOrMobile.trim(),
    password: password ?? '',
  });
  setCsrfToken('customer', res.csrfToken);
  emitStoreUpdate(STORE_KEYS.customer);
  return res.customer;
}

export async function registerCustomer(payload: {
  name: string;
  email: string;
  mobile: string;
  password?: string;
}): Promise<CustomerProfile> {
  const res = await apiPost<{ customer: CustomerProfile; csrfToken: string }>('/auth/register', {
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    mobile: payload.mobile.trim(),
    password: payload.password ?? '',
  });
  setCsrfToken('customer', res.csrfToken);
  emitStoreUpdate(STORE_KEYS.customer);
  return res.customer;
}

export async function logoutCustomer(): Promise<void> {
  try {
    const res = await apiPost<{ loggedOut: boolean; csrfToken?: string }>('/auth/logout', {});
    setCsrfToken('customer', null);
    if (res.csrfToken) {
      setCsrfToken('anon', res.csrfToken);
    }
  } finally {
    emitStoreUpdate(STORE_KEYS.customer);
  }
}

export async function updateCustomerProfile(payload: {
  name: string;
  mobile: string;
}): Promise<CustomerProfile> {
  const res = await apiPatch<{ customer: CustomerProfile }>('/auth/profile', {
    name: payload.name.trim(),
    mobile: payload.mobile.trim(),
  });
  emitStoreUpdate(STORE_KEYS.customer);
  return res.customer;
}

export async function changeCustomerPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ changed: boolean; message: string }> {
  return apiPost<{ changed: boolean; message: string }>('/auth/change-password', payload);
}

export async function requestPasswordReset(
  email: string
): Promise<{ sent: boolean; message: string }> {
  return apiPost<{ sent: boolean; message: string }>('/auth/forgot-password', {
    email: email.trim().toLowerCase(),
  });
}

export async function resetCustomerPassword(payload: {
  email: string;
  token: string;
  newPassword: string;
}): Promise<{ reset: boolean; message: string }> {
  return apiPost<{ reset: boolean; message: string }>('/auth/reset-password', {
    email: payload.email.trim().toLowerCase(),
    token: payload.token.trim(),
    newPassword: payload.newPassword,
  });
}

export async function saveCustomerAddress(
  address: Omit<AddressFields, 'formatted'>
): Promise<CustomerProfile> {
  const { id, ...fields } = address;
  const res = id
    ? await apiPut<{ customer: CustomerProfile }>(
        `/account/addresses/${encodeURIComponent(id)}`,
        fields
      )
    : await apiPost<{ customer: CustomerProfile }>('/account/addresses', fields);
  return res.customer;
}

export async function deleteCustomerAddress(addressId: string): Promise<CustomerProfile> {
  const res = await apiDelete<{ customer: CustomerProfile }>(
    `/account/addresses/${encodeURIComponent(addressId)}`
  );
  return res.customer;
}

export async function submitContactEnquiry(input: {
  name: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
}): Promise<ContactEnquiry> {
  const list = readStore<ContactEnquiry[]>(STORE_KEYS.enquiries, []);
  const created: ContactEnquiry = {
    ...input,
    id: `enq-${Date.now()}`,
    status: 'New',
    createdAt: new Date().toISOString(),
  };
  writeStore(STORE_KEYS.enquiries, [created, ...list]);
  return asyncResult(created);
}

export async function getEnquiries(): Promise<ContactEnquiry[]> {
  return asyncResult(readStore<ContactEnquiry[]>(STORE_KEYS.enquiries, []));
}

export async function updateEnquiryStatus(
  id: string,
  status: ContactEnquiry['status'],
  internalNote?: string
): Promise<ContactEnquiry> {
  const list = readStore<ContactEnquiry[]>(STORE_KEYS.enquiries, []);
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) throw new Error(`Enquiry not found: ${id}`);
  const updated: ContactEnquiry = {
    ...list[idx],
    status,
    internalNote: internalNote !== undefined ? internalNote : list[idx].internalNote,
    updatedAt: new Date().toISOString(),
  };
  const next = [...list];
  next[idx] = updated;
  writeStore(STORE_KEYS.enquiries, next);
  return asyncResult(updated);
}

export async function subscribeNewsletter(email: string): Promise<{ alreadySubscribed: boolean }> {
  const clean = email.trim().toLowerCase();
  const list = readStore<string[]>(STORE_KEYS.newsletter, []);
  if (list.includes(clean)) {
    return asyncResult({ alreadySubscribed: true });
  }
  writeStore(STORE_KEYS.newsletter, [...list, clean]);
  return asyncResult({ alreadySubscribed: false });
}

export async function subscribeBackInStock(payload: {
  productId: string;
  productName: string;
  size: ProductSize;
  colour: string;
  emailOrMobile: string;
}): Promise<BackInStockRequest> {
  const list = readStore<BackInStockRequest[]>(STORE_KEYS.backInStock, []);
  const created: BackInStockRequest = {
    ...payload,
    id: `bis-${Date.now()}`,
    status: 'New',
    createdAt: new Date().toISOString(),
  };
  writeStore(STORE_KEYS.backInStock, [created, ...list]);
  return asyncResult(created);
}

export async function getBackInStockRequests(): Promise<BackInStockRequest[]> {
  const list = readStore<BackInStockRequest[]>(STORE_KEYS.backInStock, []);
  return asyncResult(
    list.map((item) => ({ ...item, status: item.status ?? 'New' }))
  );
}

export async function updateBackInStockStatus(
  id: string,
  status: NonNullable<BackInStockRequest['status']>,
  internalNote?: string
): Promise<BackInStockRequest> {
  const list = readStore<BackInStockRequest[]>(STORE_KEYS.backInStock, []);
  const idx = list.findIndex((b) => b.id === id);
  if (idx === -1) throw new Error(`Back-in-stock request not found: ${id}`);
  const updated: BackInStockRequest = {
    ...list[idx],
    status,
    internalNote: internalNote !== undefined ? internalNote : list[idx].internalNote,
  };
  const next = [...list];
  next[idx] = updated;
  writeStore(STORE_KEYS.backInStock, next);
  return asyncResult(updated);
}

export async function getRegisteredCustomers(): Promise<CustomerProfile[]> {
  return asyncResult(readDemoAccounts().map((a) => a.profile));
}

export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  mobile: string;
  isRegistered: boolean;
  active: boolean;
  orderCount: number;
  totalSpent: number;
  addresses: AddressFields[];
  orders: Order[];
  createdAt: string;
}

export async function getAllCustomerSummaries(): Promise<CustomerSummary[]> {
  const registered = readDemoAccounts().map((a) => a.profile);
  const orders = readStore<Order[]>(STORE_KEYS.orders, DEFAULT_ORDERS);

  const byKey = new Map<string, CustomerSummary>();

  for (const reg of registered) {
    const key = reg.email.trim().toLowerCase();
    byKey.set(key, {
      id: reg.id,
      name: reg.name,
      email: reg.email,
      mobile: reg.mobile,
      isRegistered: true,
      active: reg.active !== false,
      orderCount: 0,
      totalSpent: 0,
      addresses: reg.addresses,
      orders: [],
      createdAt: reg.createdAt,
    });
  }

  for (const ord of orders) {
    const key = ord.customer.email.trim().toLowerCase();
    const existing = byKey.get(key);
    const isCountableRevenue = ord.status !== 'Cancelled' && ord.status !== 'Refunded';
    if (existing) {
      existing.orders.push(ord);
      existing.orderCount += 1;
      if (isCountableRevenue) existing.totalSpent += ord.total;
      if (
        !existing.addresses.some(
          (a) => a.formatted === ord.shippingAddress.formatted
        )
      ) {
        existing.addresses.push(ord.shippingAddress);
      }
    } else {
      byKey.set(key, {
        id: ord.customerId || `guest-${key}`,
        name: ord.customer.name,
        email: ord.customer.email,
        mobile: ord.customer.mobile,
        isRegistered: false,
        active: true,
        orderCount: 1,
        totalSpent: isCountableRevenue ? ord.total : 0,
        addresses: [ord.shippingAddress],
        orders: [ord],
        createdAt: ord.createdAt,
      });
    }
  }

  return asyncResult(
    Array.from(byKey.values()).sort((a, b) => b.totalSpent - a.totalSpent)
  );
}

export async function toggleCustomerActive(customerId: string): Promise<CustomerProfile> {
  const accounts = readDemoAccounts();
  const idx = accounts.findIndex((a) => a.profile.id === customerId);
  if (idx === -1) {
    throw new Error('Only registered customer accounts can be activated or deactivated.');
  }
  const current = accounts[idx];
  const nextActive = current.profile.active === false;
  const updatedProfile: CustomerProfile = { ...current.profile, active: nextActive };
  const nextAccounts = [...accounts];
  nextAccounts[idx] = { ...current, profile: updatedProfile };
  writeDemoAccounts(nextAccounts);

  const activeSession = readStore<CustomerProfile | null>(STORE_KEYS.customer, null);
  if (activeSession && activeSession.id === customerId) {
    if (!nextActive && typeof window !== 'undefined') {
      window.localStorage.removeItem(STORE_KEYS.customer);
      emitStoreUpdate(STORE_KEYS.customer);
    } else if (nextActive) {
      writeStore(STORE_KEYS.customer, updatedProfile);
    }
  }

  return asyncResult(updatedProfile);
}

export async function resetDemoData(): Promise<void> {
  seedStoreIfNeeded(true);
  return asyncResult(undefined);
}
