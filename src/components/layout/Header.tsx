import React, { useEffect, useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { getCategories, STORE_UPDATED_EVENT } from '@/services';
import type { Category } from '@/types/store';
import { AnnouncementBar } from './AnnouncementBar';
import { MobileNavDrawer } from './MobileNavDrawer';
import { SearchOverlay } from './SearchOverlay';

export const Header: React.FC = () => {
  const { settings, cartCount, wishlist, setIsCartOpen } = useStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const load = () => {
      void getCategories(false).then(setCategories);
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap text-xs xl:text-[13px] tracking-wide transition py-1 border-b-2 ${
      isActive
        ? 'border-[var(--color-primary)] text-[var(--color-deep)] font-semibold'
        : 'border-transparent text-[var(--color-deep-muted)] hover:text-[var(--color-deep)] hover:border-[var(--color-primary)]'
    }`;

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 bg-[var(--color-card)] shadow-[0_1px_0_var(--color-border)]">
        <AnnouncementBar />

        {/* Main Header Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 grid grid-cols-3 items-center">
          {/* Left: Mobile Menu + Search Icon */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open search"
              className="p-2 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition cursor-pointer flex items-center gap-1.5"
            >
              <Search className="w-5 h-5" />
              <span className="hidden md:inline text-xs font-medium text-[var(--color-deep-muted)]">
                Search
              </span>
            </button>
          </div>

          {/* Centre: Centred Serif Brand Logo */}
          <div className="flex justify-center">
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display text-2xl sm:text-3xl font-semibold tracking-wider text-[var(--color-deep)] whitespace-nowrap"
            >
              {settings?.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.brandName}
                  className="h-8 sm:h-10 w-auto object-contain max-w-[160px]"
                />
              ) : (
                <span>{settings?.logoText ?? 'Kids N Mom'}</span>
              )}
            </Link>
          </div>

          {/* Right: Wishlist, Account & Cart */}
          <div className="flex items-center justify-end gap-1 sm:gap-2.5">
            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative p-2 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition"
            >
              <Heart className="w-5 h-5" />
              {wishlist.length > 0 && (
                <span className="absolute top-1 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[var(--color-primary)] text-[var(--color-deep)] text-[10px] font-bold flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </Link>

            <Link
              to="/account"
              aria-label="My Account"
              className="hidden sm:inline-flex p-2 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition"
            >
              <User className="w-5 h-5" />
            </Link>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label="Open shopping bag"
              className="relative p-2 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition cursor-pointer"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute top-1 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Category Menu Row (Desktop) */}
        <nav
          aria-label="Primary categories"
          className="hidden lg:block border-t border-[var(--color-border)] bg-[var(--color-card)]"
        >
          <div className="max-w-7xl mx-auto px-6 h-10 flex items-center justify-center gap-6 xl:gap-8 overflow-x-auto no-scrollbar">
            <NavLink to="/collections/best-sellers" className={navLinkClass}>
              Bestsellers
            </NavLink>
            <NavLink to="/collections/new-arrivals" className={navLinkClass}>
              New Arrivals
            </NavLink>
            {categories.map((cat) => (
              <NavLink
                key={cat.id}
                to={`/collections/${cat.slug}`}
                className={navLinkClass}
              >
                {cat.name}
              </NavLink>
            ))}
            <NavLink to="/collections/sale-and-offers" className={navLinkClass}>
              Sale &amp; Offers
            </NavLink>
            <NavLink to="/shop" end className={navLinkClass}>
              Shop All
            </NavLink>
          </div>
        </nav>
      </header>

      <MobileNavDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onOpenSearch={() => setSearchOpen(true)}
        categories={categories}
      />

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
};
