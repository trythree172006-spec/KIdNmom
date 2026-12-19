import React, { useEffect } from 'react';
import { Ruler, X } from 'lucide-react';
import type { SizeChartRow } from '@/types/store';

interface SizeGuideModalProps {
  open: boolean;
  productName: string;
  rows: SizeChartRow[];
  sizeChartImage?: string;
  onClose: () => void;
}

export const SizeGuideModal: React.FC<SizeGuideModalProps> = ({
  open,
  productName,
  rows,
  sizeChartImage,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Size Guide"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2">
            <Ruler className="w-5 h-5 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Size Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
            Garment measurements (in inches) for{' '}
            <strong className="text-[var(--color-deep)]">{productName}</strong>. Sample sizing
            table for demo purposes.
          </p>

          {sizeChartImage && (
            <div className="rounded-xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg)]">
              <img
                src={sizeChartImage}
                alt={`${productName} size chart`}
                className="w-full max-h-72 object-contain mx-auto"
              />
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] text-[var(--color-deep)] border-b border-[var(--color-border)]">
                  <th className="py-2.5 px-3 font-semibold">Size</th>
                  <th className="py-2.5 px-3 font-semibold">Chest / Bust</th>
                  <th className="py-2.5 px-3 font-semibold">Waist</th>
                  <th className="py-2.5 px-3 font-semibold">Length</th>
                  <th className="py-2.5 px-3 font-semibold">Fit / Age Note</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.size}
                    className="border-b last:border-b-0 border-[var(--color-border)] text-[var(--color-deep)]"
                  >
                    <td className="py-2.5 px-3 font-semibold">{row.label}</td>
                    <td className="py-2.5 px-3">{row.chestOrBust}</td>
                    <td className="py-2.5 px-3">{row.waist}</td>
                    <td className="py-2.5 px-3">{row.length}</td>
                    <td className="py-2.5 px-3 text-[var(--color-deep-muted)]">
                      {row.ageOrFitNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-[var(--color-deep-muted)] leading-relaxed">
            Tip: If you are between two sizes, we recommend sizing up for relaxed everyday comfort.
          </p>
        </div>
      </div>
    </div>
  );
};
