import React from 'react';
import { Banknote, Headphones, ShieldCheck, Truck } from 'lucide-react';

const CARE_ITEMS = [
  {
    icon: Banknote,
    title: 'Cash on Delivery',
    desc: 'Available across serviceable PIN codes',
  },
  {
    icon: Truck,
    title: 'Free Shipping',
    desc: 'Complimentary delivery on orders ₹1,499+',
  },
  {
    icon: ShieldCheck,
    title: 'Secure Payment',
    desc: 'Encrypted checkout & verified gateways',
  },
  {
    icon: Headphones,
    title: 'Quick Support',
    desc: 'Sizing & order assistance 6 days a week',
  },
];

export const TrustBadges: React.FC = () => {
  return (
    <section className="py-10 sm:py-12 bg-[var(--color-soft)] border-y border-[var(--color-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-center text-[var(--color-deep)] mb-8">
          We Care For Our Customers
        </h2>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {CARE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 sm:p-6 flex flex-col items-center text-center gap-2.5"
              >
                <div className="w-12 h-12 rounded-full border border-[var(--color-primary)] bg-[var(--color-soft)] flex items-center justify-center text-[var(--color-deep)]">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-sans-clean text-xs sm:text-sm font-semibold text-[var(--color-deep)]">
                  {item.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[var(--color-deep-muted)] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
