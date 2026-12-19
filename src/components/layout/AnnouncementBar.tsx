import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { getCoupons, STORE_UPDATED_EVENT } from '@/services';
import type { Coupon } from '@/types/store';

export const AnnouncementBar: React.FC = () => {
  const { settings } = useStore();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const load = () => void getCoupons(false).then(setCoupons);
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  const announcements = useMemo(() => {
    const base = settings?.announcements ?? [];
    const now = Date.now();
    const offerItems = coupons
      .filter(
        (c) =>
          c.enabled &&
          c.showInAnnouncementBar &&
          now >= new Date(c.startDate).getTime() &&
          now <= new Date(c.expiryDate).getTime()
      )
      .map((c) => ({
        id: `offer-${c.id}`,
        text:
          c.type === 'tiered' || c.type === 'bogo'
            ? `${c.title} — Auto-applied in bag`
            : `${c.title} | Use code ${c.code}`,
        link: '/shop?tag=sale',
      }));
    return [...base, ...offerItems];
  }, [settings?.announcements, coupons]);

  useEffect(() => {
    if (announcements.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % announcements.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [announcements.length]);

  if (announcements.length === 0) return null;

  const active = announcements[index % announcements.length];

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + announcements.length) % announcements.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % announcements.length);
  };

  return (
    <div className="bg-[var(--color-primary)] text-[var(--color-deep)] h-8 sm:h-9 px-3 flex items-center justify-between text-[11px] sm:text-xs font-semibold">
      <button
        type="button"
        onClick={handlePrev}
        aria-label="Previous announcement"
        className="p-1 rounded hover:bg-[var(--color-card)]/20 transition cursor-pointer shrink-0"
      >
        <ChevronLeft className="w-3.5 h-3.5 text-[var(--color-deep)]" />
      </button>

      <div className="flex-1 text-center truncate px-2">
        {active.link ? (
          <Link to={active.link} className="hover:underline underline-offset-2">
            {active.text}
          </Link>
        ) : (
          <span>{active.text}</span>
        )}
      </div>

      <button
        type="button"
        onClick={handleNext}
        aria-label="Next announcement"
        className="p-1 rounded hover:bg-[var(--color-card)]/20 transition cursor-pointer shrink-0"
      >
        <ChevronRight className="w-3.5 h-3.5 text-[var(--color-deep)]" />
      </button>
    </div>
  );
};
