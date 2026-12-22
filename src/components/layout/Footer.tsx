import React, { useEffect, useState } from 'react';
import { Facebook, Instagram, Lock, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { getSections, STORE_UPDATED_EVENT } from '@/services';
import type { Section } from '@/types/store';

export const Footer: React.FC = () => {
  const { settings } = useStore();
  const [sections, setSections] = useState<Section[]>([]);

  useEffect(() => {
    const load = () => {
      void getSections(false).then(setSections);
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  return (
    <footer className="bg-[var(--color-deep)] text-[var(--color-card)] pt-12 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-[var(--color-card)]/15">
          {/* Column 1: Info */}
          <div>
            <h3 className="font-display text-xl font-semibold tracking-wide mb-4 text-[var(--color-card)]">
              Info
            </h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-card)]/95">
              <li>
                <Link to="/about" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Track Order
                </Link>
              </li>
            </ul>
            <div className="mt-4">
              <Link
                to="/admin/login"
                rel="nofollow"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-card)]/35 px-3 py-1.5 text-xs font-medium text-[var(--color-card)] hover:border-[var(--color-soft)] hover:bg-[var(--color-card)]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-deep)] transition max-w-full"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Admin Login</span>
              </Link>
            </div>
          </div>

          {/* Column 2: Our Policies */}
          <div>
            <h3 className="font-display text-xl font-semibold tracking-wide mb-4 text-[var(--color-card)]">
              Our Policies
            </h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-card)]/95">
              <li>
                <Link to="/policies/privacy" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/return-refund" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Return &amp; Refund Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/exchange" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Exchange Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/shipping" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/cancellation" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/terms" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Quick Links */}
          <div>
            <h3 className="font-display text-xl font-semibold tracking-wide mb-4 text-[var(--color-card)]">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-card)]/95">
              <li>
                <Link to="/shop?tag=bestseller" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  Best Seller
                </Link>
              </li>
              <li>
                <Link to="/shop?inStock=1" className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition">
                  All In Stock
                </Link>
              </li>
              {sections.map((sec) => (
                <li key={sec.id}>
                  <Link
                    to={`/section/${sec.slug}`}
                    className="hover:text-[var(--color-soft)] hover:underline underline-offset-2 transition"
                  >
                    {sec.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact Us */}
          <div>
            <h3 className="font-display text-xl font-semibold tracking-wide mb-4 text-[var(--color-card)]">
              Contact Us
            </h3>
            <ul className="space-y-3 text-sm text-[var(--color-card)]/95">
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-gold)]" />
                <span>{settings?.contactPhone ?? '+91 00000 00000'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-gold)]" />
                <span className="break-all">
                  {settings?.contactEmail ?? 'care@kidsnmom-demo.example'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-gold)]" />
                <span>{settings?.address}</span>
              </li>
            </ul>

            <div className="flex items-center gap-3 mt-5">
              <a
                href={settings?.socialLinks.instagram ?? 'https://instagram.com'}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="w-9 h-9 rounded-full border border-[var(--color-card)]/30 flex items-center justify-center hover:bg-[var(--color-primary)] hover:border-[var(--color-primary)] transition"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href={settings?.socialLinks.facebook ?? 'https://facebook.com'}
                target="_blank"
                rel="noreferrer"
                aria-label="Facebook"
                className="w-9 h-9 rounded-full border border-[var(--color-card)]/30 flex items-center justify-center hover:bg-[var(--color-primary)] hover:border-[var(--color-primary)] transition"
              >
                <Facebook className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--color-card)]/90">
          <p>
            © {new Date().getFullYear()} {settings?.brandName ?? 'Kid N Mom'}. Placeholder Brand
            Storefront.
          </p>
          <p>
            {settings?.footerNote ||
              'Phase 2 Interactive Storefront & Admin Demo — No real payments or orders processed.'}
          </p>
        </div>
      </div>
    </footer>
  );
};
