import { lazy, Suspense, useEffect } from 'react';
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
import { ShopPage } from '@/pages/ShopPage';
import { TrackOrderPage } from '@/pages/TrackOrderPage';
import { WishlistPage } from '@/pages/WishlistPage';

const AdminRoutes = lazy(() => import('@/pages/admin/AdminRoutes'));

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
              <Suspense
                fallback={
                  <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep-muted)] flex items-center justify-center p-6 text-sm">
                    Loading Admin Dashboard…
                  </div>
                }
              >
                <AdminRoutes />
              </Suspense>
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
