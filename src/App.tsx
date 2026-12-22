import { Component, lazy, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StoreLayout } from '@/components/layout/StoreLayout';
import { StoreProvider } from '@/context/StoreContext';
import { AboutPage } from '@/pages/AboutPage';
import { AccountPage } from '@/pages/AccountPage';
import { CartPage } from '@/pages/CartPage';
import { CheckoutPage } from '@/pages/CheckoutPage';
import { ContactPage } from '@/pages/ContactPage';
import { FaqPage } from '@/pages/FaqPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { OrderConfirmationPage } from '@/pages/OrderConfirmationPage';
import { PolicyPageView } from '@/pages/PolicyPageView';
import { ProductDetailPage } from '@/pages/ProductDetailPage';
import { SectionPage } from '@/pages/SectionPage';
import { ShopPage } from '@/pages/ShopPage';
import { TrackOrderPage } from '@/pages/TrackOrderPage';
import { WishlistPage } from '@/pages/WishlistPage';

const AdminRoutes = lazy(() => import('@/pages/admin/AdminRoutes'));

const ADMIN_RELOAD_KEY = 'knm_admin_chunk_reload';

class AdminErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected admin rendering error.' };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    const msg = error?.message || '';
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk') ||
      error?.name === 'ChunkLoadError';

    if (isChunkError && typeof window !== 'undefined') {
      try {
        if (sessionStorage.getItem(ADMIN_RELOAD_KEY) !== '1') {
          sessionStorage.setItem(ADMIN_RELOAD_KEY, '1');
          window.location.reload();
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  componentDidMount() {
    try {
      sessionStorage.removeItem(ADMIN_RELOAD_KEY);
    } catch {
      // ignore storage errors
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-6 text-center space-y-3 shadow-sm">
            <h1 className="font-display text-2xl font-semibold">Admin failed to load</h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
            >
              Reload Admin
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route
            path="/admin/*"
            element={
              <AdminErrorBoundary>
                <Suspense
                  fallback={
                    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep-muted)] flex items-center justify-center p-6 text-sm">
                      Loading Admin Dashboard…
                    </div>
                  }
                >
                  <AdminRoutes />
                </Suspense>
              </AdminErrorBoundary>
            }
          />

          <Route
            path="/"
            element={
              <StoreLayout>
                <HomePage />
              </StoreLayout>
            }
          />

          <Route
            path="/section/:slug"
            element={
              <StoreLayout>
                <SectionPage />
              </StoreLayout>
            }
          />

          <Route
            path="/shop"
            element={
              <StoreLayout>
                <ShopPage />
              </StoreLayout>
            }
          />

          <Route
            path="/collections/:slug"
            element={
              <StoreLayout>
                <ShopPage />
              </StoreLayout>
            }
          />

          <Route
            path="/search"
            element={
              <StoreLayout>
                <ShopPage />
              </StoreLayout>
            }
          />

          <Route
            path="/products/:slug"
            element={
              <StoreLayout>
                <ProductDetailPage />
              </StoreLayout>
            }
          />

          <Route
            path="/product/:slug"
            element={
              <StoreLayout>
                <ProductDetailPage />
              </StoreLayout>
            }
          />

          <Route
            path="/cart"
            element={
              <StoreLayout>
                <CartPage />
              </StoreLayout>
            }
          />

          <Route
            path="/wishlist"
            element={
              <StoreLayout>
                <WishlistPage />
              </StoreLayout>
            }
          />

          <Route
            path="/checkout"
            element={
              <StoreLayout>
                <CheckoutPage />
              </StoreLayout>
            }
          />

          <Route
            path="/order-confirmation/:orderNumber"
            element={
              <StoreLayout>
                <OrderConfirmationPage />
              </StoreLayout>
            }
          />

          <Route
            path="/payment-failed"
            element={
              <StoreLayout>
                <OrderConfirmationPage forceFailed />
              </StoreLayout>
            }
          />

          <Route
            path="/track-order"
            element={
              <StoreLayout>
                <TrackOrderPage />
              </StoreLayout>
            }
          />

          <Route
            path="/account"
            element={
              <StoreLayout>
                <AccountPage />
              </StoreLayout>
            }
          />

          <Route
            path="/about"
            element={
              <StoreLayout>
                <AboutPage />
              </StoreLayout>
            }
          />

          <Route
            path="/contact"
            element={
              <StoreLayout>
                <ContactPage />
              </StoreLayout>
            }
          />

          <Route
            path="/faq"
            element={
              <StoreLayout>
                <FaqPage />
              </StoreLayout>
            }
          />

          <Route
            path="/policies/:slug"
            element={
              <StoreLayout>
                <PolicyPageView />
              </StoreLayout>
            }
          />

          <Route
            path="*"
            element={
              <StoreLayout>
                <NotFoundPage />
              </StoreLayout>
            }
          />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}

export default App;
