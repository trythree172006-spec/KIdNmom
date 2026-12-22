import {
  apiDownloadCsv,
  ApiError,
  apiGet,
  apiPatch,
  apiPost,
} from '@/api/client';
import type {
  AddressFields,
  CartItem,
  Order,
  OrderStatus,
  PaymentMethod,
  ReturnExchangeRequest,
} from '@/types/store';
import { emitStoreUpdate, STORE_KEYS } from './db';

export interface PlaceOrderPayload {
  customerId?: string;
  customer: {
    name: string;
    mobile: string;
    email: string;
  };
  shippingAddress: Omit<AddressFields, 'formatted'>;
  items?: CartItem[];
  paymentMethod: PaymentMethod;
  couponCode?: string;
  automaticDiscount?: number;
  automaticOfferCode?: string;
}

export interface OrderDocumentData {
  order: Order;
  seller: {
    brandName: string;
    address: string;
    contactPhone: string;
    contactEmail: string;
    gstin: string;
    gstRatePercent: number;
    hsnCode: string;
    currencySymbol: string;
  };
  taxBreakup: {
    gstRatePercent: number;
    halfGstRatePercent: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    gstTotal: number;
  };
}

export const SIMULATED_SHIPROCKET_COURIERS: string[] = [
  'Delhivery Surface (Demo)',
  'BlueDart Air (Demo)',
  'Xpressbees Express (Demo)',
  'DTDC Priority (Demo)',
];

const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'Cancelled'],
  Packed: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: ['Returned', 'Refunded'],
  Returned: ['Refunded'],
  Cancelled: [],
  Refunded: [],
};

export function getAllowedNextOrderStatuses(current: OrderStatus): OrderStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[current] ?? [];
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_ORDER_TRANSITIONS[from] ?? []).includes(to);
}

export function formatCompleteAddress(addr: Omit<AddressFields, 'formatted'>): string {
  return [
    addr.houseFlat,
    addr.streetArea,
    addr.landmark ? `Landmark: ${addr.landmark}` : '',
    addr.city,
    addr.district,
    `${addr.state} - ${addr.pinCode}`,
    addr.country,
  ]
    .filter((part) => Boolean(part && part.trim()))
    .join(', ');
}

export async function getMyOrders(): Promise<Order[]> {
  try {
    const res = await apiGet<{ orders: Order[] }>('/orders/my');
    return res.orders;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return [];
    }
    throw err;
  }
}

export async function getOrders(filters?: {
  search?: string;
  status?: string;
  paymentMethod?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<Order[]> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.paymentMethod && filters.paymentMethod !== 'all') {
    qs.set('paymentMethod', filters.paymentMethod);
  }
  if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
  const query = qs.toString() ? `?${qs.toString()}` : '';

  try {
    const res = await apiGet<{ orders: Order[] }>(`/admin/orders${query}`);
    return res.orders;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return [];
    }
    throw err;
  }
}

export async function getAdminReturns(): Promise<Order[]> {
  try {
    const res = await apiGet<{ orders: Order[] }>('/admin/returns');
    return res.orders;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return [];
    }
    throw err;
  }
}

export async function getOrderByNumber(orderNumber: string): Promise<Order | null> {
  try {
    const res = await apiGet<{ order: Order }>(`/orders/${encodeURIComponent(orderNumber)}`);
    return res.order;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      return null;
    }
    throw err;
  }
}

export async function getOrdersByCustomer(_emailOrMobile?: string): Promise<Order[]> {
  return getMyOrders();
}

export async function placeOrder(payload: PlaceOrderPayload): Promise<Order> {
  const res = await apiPost<{ order: Order }>('/orders', {
    customer: payload.customer,
    shippingAddress: payload.shippingAddress,
    paymentMethod: payload.paymentMethod,
    couponCode: payload.couponCode || undefined,
  });
  emitStoreUpdate(STORE_KEYS.orders);
  emitStoreUpdate(STORE_KEYS.products);
  return res.order;
}

export async function cancelMyOrder(orderNumber: string, reason: string): Promise<Order> {
  const res = await apiPost<{ order: Order }>(
    `/orders/${encodeURIComponent(orderNumber)}/cancel`,
    { reason }
  );
  emitStoreUpdate(STORE_KEYS.orders);
  emitStoreUpdate(STORE_KEYS.products);
  return res.order;
}

export async function updateOrderStatus(
  orderNumber: string,
  nextStatus: OrderStatus,
  reason?: string,
  extra?: { rejectionReason?: string; courierName?: string; awbNumber?: string }
): Promise<Order> {
  const res = await apiPatch<{ order: Order }>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/status`,
    {
      status: nextStatus,
      reason: extra?.rejectionReason ?? reason,
      rejectionReason: extra?.rejectionReason,
      isRejection: Boolean(extra?.rejectionReason),
    }
  );
  emitStoreUpdate(STORE_KEYS.orders);
  emitStoreUpdate(STORE_KEYS.products);
  return res.order;
}

export async function getOrderPrintDocument(orderNumber: string): Promise<OrderDocumentData> {
  return apiGet<OrderDocumentData>(
    `/admin/orders/${encodeURIComponent(orderNumber)}/documents`
  );
}

export async function exportOrdersCsvFromApi(filters?: {
  search?: string;
  status?: string;
  paymentMethod?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.paymentMethod && filters?.paymentMethod !== 'all') {
    qs.set('paymentMethod', filters.paymentMethod);
  }
  if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  await apiDownloadCsv(
    `/admin/orders/export.csv${query}`,
    `kids-n-mom-orders-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export async function trackOrder(
  orderNumber: string,
  emailOrMobile: string
): Promise<Order | null> {
  try {
    const res = await apiPost<{ order: Order }>('/orders/track', {
      orderNumber: orderNumber.trim(),
      contact: emailOrMobile.trim(),
    });
    return res.order;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function submitReturnOrExchange(
  orderNumber: string,
  input: {
    type: ReturnExchangeRequest['type'];
    reason: string;
    notes?: string;
  }
): Promise<Order> {
  const res = await apiPost<{ order: Order }>(
    `/orders/${encodeURIComponent(orderNumber)}/returns`,
    input
  );
  emitStoreUpdate(STORE_KEYS.orders);
  return res.order;
}

export async function updateReturnRequestStatus(
  orderNumber: string,
  nextStatus: ReturnExchangeRequest['status'],
  options?: {
    adminNote?: string;
    reversePickupCourier?: string;
    reversePickupAwb?: string;
    refundAmount?: number;
  }
): Promise<Order> {
  const res = await apiPatch<{ order: Order }>(
    `/admin/returns/${encodeURIComponent(orderNumber)}`,
    {
      status: nextStatus,
      adminNote: options?.adminNote,
      reversePickupCourier: options?.reversePickupCourier,
      reversePickupAwb: options?.reversePickupAwb,
      refundAmount: options?.refundAmount,
    }
  );
  emitStoreUpdate(STORE_KEYS.orders);
  return res.order;
}

export async function assignCourierAndGenerateAwb(
  _orderNumber: string,
  _courierName: string
): Promise<Order> {
  throw new Error('Shiprocket dispatch integration will be connected in the next backend step.');
}

export async function scheduleOrderPickup(_orderNumber: string): Promise<Order> {
  throw new Error('Shiprocket pickup scheduling will be connected in the next backend step.');
}

export async function issueSimulatedRefund(
  _orderNumber: string,
  _amount: number,
  _reason: string
): Promise<Order> {
  throw new Error('Razorpay payment & refund integration will be connected in the next backend step.');
}

export interface AdminPaymentRecord {
  id: string;
  transactionId: string;
  orderNumber: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  gateway: string;
  method: PaymentMethod;
  amount: number;
  currency: string;
  rawStatus: string;
  displayStatus: 'Successful' | 'Pending' | 'Failed' | 'Refunded' | 'Cancelled';
  statusNote: string;
  verified: boolean;
  wasCollected: boolean;
  orderStatus: OrderStatus;
  orderPaymentStatus: string;
  refundId: string | null;
  refundAmount: number;
  refundReason: string | null;
  refundedAt: string | null;
  createdAt: string;
}

export interface AdminPaymentMethodBreakdown {
  method: string;
  totalCount: number;
  totalAmount: number;
  collectedCount: number;
  collectedAmount: number;
  pendingCount: number;
  pendingAmount: number;
}

export interface AdminPaymentsSummary {
  totalRecords: number;
  totalReceived: number;
  pendingCount: number;
  pendingAmount: number;
  successfulCount: number;
  successfulAmount: number;
  failedCount: number;
  failedAmount: number;
  refundedCount: number;
  refundsAmount: number;
  cancelledCount: number;
  cancelledAmount: number;
  netCollectedRevenue: number;
  breakdown: Record<string, AdminPaymentMethodBreakdown>;
}

export interface AdminPaymentsResponse {
  razorpayConnected: boolean;
  summary: AdminPaymentsSummary;
  payments: AdminPaymentRecord[];
}

export interface AdminPaymentFilters {
  status?: string;
  method?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

function buildPaymentQuery(filters?: AdminPaymentFilters): string {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.method && filters.method !== 'all') qs.set('method', filters.method);
  if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export async function getAdminPayments(
  filters?: AdminPaymentFilters
): Promise<AdminPaymentsResponse> {
  return apiGet<AdminPaymentsResponse>(`/admin/payments${buildPaymentQuery(filters)}`);
}

export async function exportPaymentsCsvFromApi(filters?: AdminPaymentFilters): Promise<void> {
  await apiDownloadCsv(
    `/admin/payments/export.csv${buildPaymentQuery(filters)}`,
    `kids-n-mom-payments-${new Date().toISOString().slice(0, 10)}.csv`
  );
}
