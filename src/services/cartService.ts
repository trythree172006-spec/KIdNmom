import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/api/client';
import type { CartQuote } from '@/types/store';

export interface CartMutationResult {
  cart: CartQuote;
  capped?: boolean;
  maxStock?: number;
}

export async function fetchCart(): Promise<CartQuote> {
  const res = await apiGet<{ cart: CartQuote }>('/cart');
  return res.cart;
}

export function addCartItem(variantSku: string, quantity: number): Promise<CartMutationResult> {
  return apiPost<CartMutationResult>('/cart/items', { variantSku, quantity });
}

export function updateCartItem(itemId: string, quantity: number): Promise<CartMutationResult> {
  return apiPatch<CartMutationResult>(`/cart/items/${encodeURIComponent(itemId)}`, { quantity });
}

export function removeCartItem(itemId: string): Promise<CartMutationResult> {
  return apiDelete<CartMutationResult>(`/cart/items/${encodeURIComponent(itemId)}`);
}

export function clearServerCart(): Promise<CartMutationResult> {
  return apiDelete<CartMutationResult>('/cart');
}

export function applyCartCoupon(code: string): Promise<CartMutationResult & { message: string }> {
  return apiPost<CartMutationResult & { message: string }>('/cart/coupon', { code });
}

export function removeCartCoupon(): Promise<CartMutationResult> {
  return apiDelete<CartMutationResult>('/cart/coupon');
}

export async function getWishlist(): Promise<string[]> {
  const res = await apiGet<{ productIds: string[] }>('/wishlist');
  return res.productIds;
}

export async function addToWishlist(productId: string): Promise<string[]> {
  const res = await apiPut<{ productIds: string[] }>(`/wishlist/${encodeURIComponent(productId)}`, {});
  return res.productIds;
}

export async function removeFromWishlist(productId: string): Promise<string[]> {
  const res = await apiDelete<{ productIds: string[] }>(`/wishlist/${encodeURIComponent(productId)}`);
  return res.productIds;
}
