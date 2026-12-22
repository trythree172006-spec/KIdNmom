import React, { useCallback, useEffect, useRef } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { hasRealAwb } from '@/services';
import type { Order, StoreSettings } from '@/types/store';

export type ShippingPrintDocType = 'shipping-label' | 'packing-slip';

export interface SellerPrintInfo {
  brandName: string;
  logoUrl?: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  currencySymbol: string;
}

export function resolveSellerPrintInfo(
  settings?: StoreSettings | null,
  override?: Partial<SellerPrintInfo>
): SellerPrintInfo {
  return {
    brandName: override?.brandName ?? settings?.brandName ?? 'Kids N Mom',
    logoUrl: override?.logoUrl ?? settings?.logoUrl,
    address: override?.address ?? settings?.address ?? '',
    contactPhone: override?.contactPhone ?? settings?.contactPhone ?? '',
    contactEmail: override?.contactEmail ?? settings?.contactEmail ?? '',
    currencySymbol: override?.currencySymbol ?? settings?.currencySymbol ?? '₹',
  };
}

/**
 * Clean vector barcode SVG rendered ONLY when an order carries a real courier AWB.
 */
export const RealAwbBarcodeSvg: React.FC<{ awb: string }> = ({ awb }) => {
  const chars = awb.split('');
  let x = 8;
  const bars: Array<{ x: number; w: number }> = [];
  for (let i = 0; i < chars.length; i++) {
    const val = chars[i].charCodeAt(0);
    const w1 = (val % 3) + 1.5;
    const w2 = ((val >> 2) % 2) + 1.5;
    bars.push({ x, w: w1 });
    x += w1 + 2.5;
    bars.push({ x, w: w2 });
    x += w2 + 3;
  }

  return (
    <svg
      viewBox={`0 0 ${Math.max(180, x + 8)} 46`}
      className="w-56 h-11 text-[var(--color-deep)] print:text-black"
      aria-label={`Barcode for AWB ${awb}`}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={3} width={b.w} height={36} fill="currentColor" />
      ))}
    </svg>
  );
};

interface ShippingSheetProps {
  order: Order;
  seller: SellerPrintInfo;
}

/**
 * Separate 4x6 inch Shipping Label layout.
 * Never prints fake AWB numbers or barcodes — only renders AWB & barcode when a real AWB exists.
 */
export const ShippingLabelSheet: React.FC<ShippingSheetProps> = ({ order, seller }) => {
  const currency = seller.currencySymbol || '₹';
  const isCod = order.paymentMethod === 'COD';
  const realAwb = hasRealAwb(order.tracking.awbNumber);
  const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const recipientName = order.shippingAddress.fullName || order.customer.name;
  const recipientMobile = order.shippingAddress.mobile || order.customer.mobile;

  return (
    <article className="print-label-card mx-auto w-full max-w-[384px] border-2 border-[var(--color-deep)] rounded-xl bg-[var(--color-card)] p-4 flex flex-col justify-between gap-3 text-[var(--color-deep)] text-xs">
      <div className="space-y-3">
        {/* Header: Logo + Payment Mode */}
        <div className="flex items-start justify-between gap-2 border-b-2 border-[var(--color-deep)] pb-2.5">
          <div className="min-w-0">
            {seller.logoUrl ? (
              <img
                src={seller.logoUrl}
                alt={seller.brandName}
                className="h-7 w-auto max-w-[150px] object-contain"
              />
            ) : (
              <p className="font-display text-2xl font-bold leading-none">{seller.brandName}</p>
            )}
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-deep-muted)] mt-1">
              Shipping Label
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wide shrink-0 ${
              isCod
                ? 'bg-[var(--color-deep)] text-[var(--color-card)]'
                : 'border-2 border-[var(--color-deep)] text-[var(--color-deep)]'
            }`}
          >
            {isCod ? 'COD' : 'PREPAID'}
          </span>
        </div>

        {/* COD / Prepaid Callout */}
        <div
          className={`rounded-lg px-3 py-1.5 text-center font-bold text-xs ${
            isCod
              ? 'border-2 border-[var(--color-deep)] bg-[var(--color-bg)]'
              : 'border border-[var(--color-border)] bg-[var(--color-bg)]'
          }`}
        >
          {isCod
            ? `COD — Amount to Collect: ${currency}${order.total.toLocaleString('en-IN')}`
            : 'PREPAID — Do Not Collect Cash'}
        </div>

        {/* Order ID & Date */}
        <div className="flex items-center justify-between gap-2 text-[11px] border-b border-[var(--color-border)] pb-2">
          <div>
            <p className="text-[10px] uppercase text-[var(--color-deep-muted)]">Order ID</p>
            <p className="font-bold text-xs">{order.orderNumber}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase text-[var(--color-deep-muted)]">Order Date</p>
            <p className="font-semibold">
              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>
        </div>

        {/* Deliver To */}
        <div className="space-y-0.5 text-[11px] leading-snug border-b border-[var(--color-border)] pb-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
            Deliver To
          </p>
          <p className="text-sm font-bold leading-tight">{recipientName}</p>
          <p className="font-semibold">Mobile: {recipientMobile}</p>
          <p>{order.shippingAddress.houseFlat}</p>
          <p>{order.shippingAddress.streetArea}</p>
          {order.shippingAddress.landmark && <p>Landmark: {order.shippingAddress.landmark}</p>}
          <p>
            {order.shippingAddress.city}
            {order.shippingAddress.district ? `, ${order.shippingAddress.district}` : ''},{' '}
            {order.shippingAddress.state}
          </p>
          <p className="text-xs font-bold pt-0.5">
            PIN: {order.shippingAddress.pinCode} · {order.shippingAddress.country}
          </p>
        </div>

        {/* Order Items (Name, Size, Colour, Qty) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
              Items ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
            </p>
          </div>
          <ul className="space-y-1 text-[11px]">
            {order.items.map((item, idx) => (
              <li
                key={`${item.variantSku}-${idx}`}
                className="flex items-start justify-between gap-2 border-b border-dashed border-[var(--color-border)] pb-1 last:border-b-0 last:pb-0"
              >
                <span className="min-w-0">
                  <strong className="font-semibold">{item.name}</strong>
                  <span className="block text-[10px] text-[var(--color-deep-muted)]">
                    Size: {SIZE_DISPLAY_LABELS[item.size] ?? item.size} · Colour: {item.colour}
                  </span>
                </span>
                <span className="font-bold whitespace-nowrap">× {item.quantity}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* AWB & Barcode ONLY when a real AWB is present */}
        {realAwb && (
          <div className="border-t-2 border-[var(--color-deep)] pt-2.5 flex flex-col items-center gap-1">
            <RealAwbBarcodeSvg awb={order.tracking.awbNumber.trim()} />
            <p className="text-xs font-bold tracking-widest">
              AWB: {order.tracking.awbNumber.trim()}
            </p>
            {order.tracking.courierName &&
              order.tracking.courierName !== 'Pending Assignment' && (
                <p className="text-[10px] text-[var(--color-deep-muted)]">
                  Courier: {order.tracking.courierName}
                </p>
              )}
          </div>
        )}
      </div>

      {/* Return / Sender Info */}
      <div className="border-t border-[var(--color-border)] pt-2 text-[10px] text-[var(--color-deep-muted)] leading-snug">
        <p className="font-semibold text-[var(--color-deep)]">From / Return To: {seller.brandName}</p>
        {seller.address && <p>{seller.address}</p>}
        {seller.contactPhone && <p>Ph: {seller.contactPhone}</p>}
      </div>
    </article>
  );
};

/**
 * Separate A4 Packing Slip layout.
 */
export const PackingSlipSheet: React.FC<ShippingSheetProps> = ({ order, seller }) => {
  const currency = seller.currencySymbol || '₹';
  const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const realAwb = hasRealAwb(order.tracking.awbNumber);
  const isCod = order.paymentMethod === 'COD';

  return (
    <article className="print-packing-slip space-y-5 text-[var(--color-deep)] text-xs sm:text-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[var(--color-deep)] pb-4">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--color-deep-muted)]">
            Packing Slip
          </p>
          {seller.logoUrl ? (
            <img
              src={seller.logoUrl}
              alt={seller.brandName}
              className="h-9 w-auto max-w-[190px] object-contain"
            />
          ) : (
            <h2 className="font-display text-3xl font-semibold leading-none">{seller.brandName}</h2>
          )}
          {seller.address && (
            <p className="text-xs text-[var(--color-deep-muted)] max-w-sm">{seller.address}</p>
          )}
          {(seller.contactPhone || seller.contactEmail) && (
            <p className="text-xs text-[var(--color-deep-muted)]">
              {seller.contactPhone}
              {seller.contactPhone && seller.contactEmail ? ' · ' : ''}
              {seller.contactEmail}
            </p>
          )}
        </div>

        <div className="text-left sm:text-right text-xs space-y-1">
          <p className="font-bold text-sm">Order #{order.orderNumber}</p>
          <p>
            Date:{' '}
            {new Date(order.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
          <p>Status: {order.status}</p>
          <p>
            Payment: <strong>{isCod ? 'COD' : `Prepaid (${order.paymentMethod})`}</strong> (
            {order.paymentStatus})
          </p>
          <p>Total Qty: {totalUnits} units</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[var(--color-bg)] rounded-xl p-4 text-xs">
        <div className="space-y-0.5">
          <p className="font-bold uppercase tracking-wider text-[11px] mb-1">Deliver To</p>
          <p className="font-bold text-sm">{order.shippingAddress.fullName || order.customer.name}</p>
          <p className="font-semibold">
            Mobile: {order.shippingAddress.mobile || order.customer.mobile}
          </p>
          <p>{order.customer.email}</p>
          <p>{order.shippingAddress.houseFlat}</p>
          <p>{order.shippingAddress.streetArea}</p>
          {order.shippingAddress.landmark && <p>Landmark: {order.shippingAddress.landmark}</p>}
          <p>
            {order.shippingAddress.city}
            {order.shippingAddress.district ? `, ${order.shippingAddress.district}` : ''}
          </p>
          <p>
            {order.shippingAddress.state} — {order.shippingAddress.pinCode},{' '}
            {order.shippingAddress.country}
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-bold uppercase tracking-wider text-[11px] mb-1">Dispatch Details</p>
          <p>
            Courier:{' '}
            <strong>
              {order.tracking.courierName && order.tracking.courierName !== 'Pending Assignment'
                ? order.tracking.courierName
                : 'Not assigned'}
            </strong>
          </p>
          <p>
            AWB: <strong>{realAwb ? order.tracking.awbNumber.trim() : 'Not assigned'}</strong>
          </p>
          {isCod && (
            <p className="font-bold pt-1">
              COD Amount to Collect: {currency}
              {order.total.toLocaleString('en-IN')}
            </p>
          )}
        </div>
      </div>

      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b-2 border-[var(--color-deep)] text-[11px] uppercase text-[var(--color-deep-muted)]">
            <th className="py-2 pr-2">SKU</th>
            <th className="py-2 px-2">Product Name</th>
            <th className="py-2 px-2">Colour</th>
            <th className="py-2 px-2">Size</th>
            <th className="py-2 px-2 text-center">Qty</th>
            <th className="py-2 px-2 text-right">Price</th>
            <th className="py-2 px-2 text-right">Total</th>
            <th className="py-2 pl-2 text-right">Packed</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {order.items.map((item, idx) => (
            <tr key={`${item.variantSku}-${idx}`}>
              <td className="py-2.5 pr-2 font-medium whitespace-nowrap">{item.variantSku}</td>
              <td className="py-2.5 px-2 font-semibold">{item.name}</td>
              <td className="py-2.5 px-2">{item.colour}</td>
              <td className="py-2.5 px-2 whitespace-nowrap">
                {SIZE_DISPLAY_LABELS[item.size] ?? item.size}
              </td>
              <td className="py-2.5 px-2 text-center font-bold">{item.quantity}</td>
              <td className="py-2.5 px-2 text-right whitespace-nowrap">
                {currency}
                {item.unitPrice.toLocaleString('en-IN')}
              </td>
              <td className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                {currency}
                {item.lineTotal.toLocaleString('en-IN')}
              </td>
              <td className="py-2.5 pl-2 text-right whitespace-nowrap">[ &nbsp; ]</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end">
        <div className="w-full sm:w-72 border-t border-[var(--color-border)] pt-3 space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--color-deep-muted)]">Subtotal</span>
            <span>
              {currency}
              {order.subtotal.toLocaleString('en-IN')}
            </span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between">
              <span className="text-[var(--color-deep-muted)]">
                Discount{order.couponCode ? ` (${order.couponCode})` : ''}
              </span>
              <span>
                -{currency}
                {order.discount.toLocaleString('en-IN')}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[var(--color-deep-muted)]">Shipping</span>
            <span>
              {order.shippingCharge === 0
                ? 'FREE'
                : `${currency}${order.shippingCharge.toLocaleString('en-IN')}`}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[var(--color-border)] font-bold text-sm">
            <span>Grand Total</span>
            <span>
              {currency}
              {order.total.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};

interface BulkPrintModalProps {
  open: boolean;
  orders: Order[];
  docType: ShippingPrintDocType;
  autoAction?: 'print' | 'pdf' | null;
  onClose: () => void;
}

export const BulkPrintModal: React.FC<BulkPrintModalProps> = ({
  open,
  orders,
  docType,
  autoAction = null,
  onClose,
}) => {
  const { settings, showToast } = useStore();
  const autoTriggeredRef = useRef(false);

  const runPrint = useCallback(
    (asPdf: boolean) => {
      const originalTitle = document.title;
      const dateStr = new Date().toISOString().slice(0, 10);
      const label = docType === 'shipping-label' ? 'Shipping-Labels' : 'Packing-Slips';
      const suffix = orders.length === 1 ? orders[0].orderNumber : `${orders.length}-Orders-${dateStr}`;
      document.title = `KidsNMom-${label}-${suffix}`;
      if (asPdf) {
        showToast('Choose "Save as PDF" as the destination in the print dialog.', 'info');
      }
      window.print();
      window.setTimeout(() => {
        document.title = originalTitle;
      }, 600);
    },
    [docType, orders, showToast]
  );

  useEffect(() => {
    if (!open) {
      autoTriggeredRef.current = false;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !autoAction || orders.length === 0 || autoTriggeredRef.current) return;
    autoTriggeredRef.current = true;
    const timer = window.setTimeout(() => {
      runPrint(autoAction === 'pdf');
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, autoAction, orders.length, runPrint]);

  if (!open || orders.length === 0) return null;

  const seller = resolveSellerPrintInfo(settings);
  const titleText =
    docType === 'shipping-label'
      ? `Shipping Labels (4×6 in) — ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}`
      : `Packing Slips (A4) — ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}`;

  return (
    <div
      className="print-only-container fixed inset-0 z-50 bg-[var(--color-deep)]/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
      onClick={onClose}
    >
      <div
        className="print-sheet max-w-4xl w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-bg)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-bold text-[var(--color-deep)]">{titleText}</p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runPrint(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => runPrint(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 rounded-full hover:bg-[var(--color-card)] text-[var(--color-deep)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-8 overflow-y-auto space-y-8 print:p-0 print:space-y-0">
          {orders.map((ord, idx) => (
            <div
              key={ord.id}
              className={idx < orders.length - 1 ? 'print-page-break' : undefined}
            >
              {docType === 'shipping-label' ? (
                <ShippingLabelSheet order={ord} seller={seller} />
              ) : (
                <PackingSlipSheet order={ord} seller={seller} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
