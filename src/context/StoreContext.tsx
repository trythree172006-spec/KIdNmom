import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError } from '@/api/client';
import { normalizeThemeColors } from '@/data/settings';
import {
  addCartItem,
  addToWishlist,
  applyCartCoupon,
  clearServerCart,
  fetchCart,
  getCurrentCustomer,
  getSettings,
  getWishlist,
  removeCartCoupon,
  removeCartItem,
  removeFromWishlist,
  seedStoreIfNeeded,
  STORE_UPDATED_EVENT,
  updateCartItem,
} from '@/services';
import type {
  CartItem,
  CartQuote,
  CustomerProfile,
  PricedCartItem,
  StoreSettings,
} from '@/types/store';

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'error';
}

interface StoreContextValue {
  settings: StoreSettings | null;
  /** Server-priced cart lines (prices come from the API, never from the browser). */
  cart: PricedCartItem[];
  /** Full server price breakdown: offers, coupon, shipping, total. */
  quote: CartQuote | null;
  wishlist: string[];
  customer: CustomerProfile | null;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  appliedCouponCode: string | null;
  applyCoupon: (code: string) => Promise<string>;
  removeCoupon: () => Promise<void>;
  cartCount: number;
  cartSubtotal: number;
  addToCart: (item: CartItem, options?: { openDrawer?: boolean }) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCartState: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<boolean>;
  isWishlisted: (productId: string) => boolean;
  refreshStore: () => Promise<void>;
  setCustomerState: (profile: CustomerProfile | null) => void;
  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const applyServerCart = useCallback(
    (next: CartQuote) => {
      setQuote(next);
      if (next.couponRemoved && next.couponError) {
        showToast(`Coupon removed: ${next.couponError}`, 'info');
      }
    },
    [showToast]
  );

  const errorMessage = (err: unknown, fallback: string) =>
    err instanceof ApiError || err instanceof Error ? err.message : fallback;

  const refreshStore = useCallback(async () => {
    seedStoreIfNeeded(false);
    const [loadedSettings, loadedCart, loadedWishlist, loadedCustomer] = await Promise.all([
      getSettings(),
      fetchCart().catch(() => null),
      getWishlist().catch(() => [] as string[]),
      getCurrentCustomer(),
    ]);
    setSettings(loadedSettings);
    if (loadedCart) applyServerCart(loadedCart);
    setWishlist(loadedWishlist);
    setCustomer(loadedCustomer);

    // Sync CSS theme variables & favicon with StoreSettings
    if (loadedSettings && typeof document !== 'undefined') {
      const root = document.documentElement;
      const safeColors = normalizeThemeColors(loadedSettings.colors);
      root.style.setProperty('--color-bg', safeColors.bg);
      root.style.setProperty('--color-primary', safeColors.primary);
      root.style.setProperty('--color-deep', safeColors.deep);
      root.style.setProperty('--color-accent', safeColors.accent);
      root.style.setProperty('--color-card', safeColors.card);
      root.style.setProperty('--color-soft', safeColors.soft);
      root.style.setProperty('--color-gold', safeColors.gold);
    }
    if (loadedSettings?.faviconUrl && typeof document !== 'undefined') {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = loadedSettings.faviconUrl;
    }
  }, [applyServerCart]);

  useEffect(() => {
    void refreshStore();

    const handleStoreUpdate = () => {
      void refreshStore();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key?.startsWith('knm_demo_v2_')) {
        void refreshStore();
      }
    };

    window.addEventListener(STORE_UPDATED_EVENT, handleStoreUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, handleStoreUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshStore]);

  const addToCart = useCallback(
    async (item: CartItem, options?: { openDrawer?: boolean }) => {
      try {
        const res = await addCartItem(item.variantSku, item.quantity);
        applyServerCart(res.cart);
        if (options?.openDrawer !== false) {
          setIsCartOpen(true);
        }
        if (res.capped) {
          showToast(`Maximum available stock (${res.maxStock}) in bag for ${item.name}`, 'info');
        } else {
          showToast(`Added ${item.name} (${item.size}) to bag`, 'success');
        }
      } catch (err) {
        showToast(errorMessage(err, 'Could not add this item to your bag.'), 'error');
      }
    },
    [applyServerCart, showToast]
  );

  const updateCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      try {
        const res = await updateCartItem(itemId, quantity);
        applyServerCart(res.cart);
        if (res.capped) {
          showToast(`Only ${res.maxStock} available in this variant`, 'info');
        }
      } catch (err) {
        showToast(errorMessage(err, 'Could not update quantity.'), 'error');
        void fetchCart().then(applyServerCart).catch(() => undefined);
      }
    },
    [applyServerCart, showToast]
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      try {
        const res = await removeCartItem(itemId);
        applyServerCart(res.cart);
        showToast('Removed item from bag', 'info');
      } catch (err) {
        showToast(errorMessage(err, 'Could not remove item.'), 'error');
      }
    },
    [applyServerCart, showToast]
  );

  const clearCartState = useCallback(async () => {
    try {
      const res = await clearServerCart();
      applyServerCart(res.cart);
    } catch (err) {
      showToast(errorMessage(err, 'Could not clear your bag.'), 'error');
    }
  }, [applyServerCart, showToast]);

  const applyCoupon = useCallback(
    async (code: string): Promise<string> => {
      const res = await applyCartCoupon(code);
      applyServerCart(res.cart);
      return res.message;
    },
    [applyServerCart]
  );

  const removeCoupon = useCallback(async () => {
    const res = await removeCartCoupon();
    applyServerCart(res.cart);
  }, [applyServerCart]);

  const toggleWishlist = useCallback(
    async (productId: string): Promise<boolean> => {
      const exists = wishlist.includes(productId);
      try {
        const next = exists
          ? await removeFromWishlist(productId)
          : await addToWishlist(productId);
        setWishlist(next);
        showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'info');
        return !exists;
      } catch (err) {
        showToast(errorMessage(err, 'Could not update wishlist.'), 'error');
        return exists;
      }
    },
    [showToast, wishlist]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist]
  );

  const cart = quote?.items ?? [];
  const cartCount = quote?.itemCount ?? 0;
  const cartSubtotal = quote?.subtotal ?? 0;

  return (
    <StoreContext.Provider
      value={{
        settings,
        cart,
        quote,
        wishlist,
        customer,
        isCartOpen,
        setIsCartOpen,
        appliedCouponCode: quote?.couponCode ?? null,
        applyCoupon,
        removeCoupon,
        cartCount,
        cartSubtotal,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCartState,
        toggleWishlist,
        isWishlisted,
        refreshStore,
        setCustomerState: setCustomer,
        toasts,
        showToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
