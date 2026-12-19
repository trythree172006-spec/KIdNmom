import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { getOrderPrintDocument, type OrderDocumentData } from '@/services';
import type { Order } from '@/types/store';

export type PrintDocType = 'packing-slip' | 'invoice' | 'shipping-label';

interface OrderPrintModalProps {
  open: boolean;
  order: Order | null;
  initialDoc: PrintDocType;
  onClose: () => void;
}

const SimulatedBarcodeSvg: React.FC<{ code: string }> = ({ code }) => {
  const chars = code.split('');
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
      viewBox={`0 0 ${Math.max(180, x + 8)} 48`}
      className="w-56 h-12"
      aria-label={`Simulated barcode for ${code}`}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={4} width={b.w} height={36} fill="currentColor" />
      ))}
    </svg>
  );
};

export const OrderPrintModal: React.FC<OrderPrintModalProps> = ({
  open,
  order,
  initialDoc,
  onClose,
}) => {
  const { settings } = useStore();
  const [docType, setDocType] = useState<PrintDocType>(initialDoc);
  const [docData, setDocData] = useState<OrderDocumentData | null>(null);

  useEffect(() => {
    if (open) setDocType(initialDoc);
  }, [open, initialDoc]);

  useEffect(() => {
    if (!open || !order) {
      setDocData(null);
      return;
    }
    let cancelled = false;
    void getOrderPrintDocument(order.orderNumber)
      .then((res) => {
        if (!cancelled) setDocData(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, order]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !order) return null;

  const activeOrder = docData?.order ?? order;
  const seller = docData?.seller ?? {
    brandName: settings?.brandName ?? 'Kids N Mom',
    address: settings?.address ?? '',
    contactPhone: settings?.contactPhone ?? '',
    contactEmail: settings?.contactEmail ?? '',
    gstin: settings?.gstinPlaceholder ?? '',
    gstRatePercent: settings?.gstRatePercent ?? 5,
    hsnCode: settings?.hsnPlaceholder ?? '6204 / 6111',
    currencySymbol: settings?.currencySymbol ?? '₹',
  };
  const currency = seller.currencySymbol || '₹';
  const totalUnits = activeOrder.items.reduce((sum, i) => sum + i.quantity, 0);
  const gstRate = docData?.taxBreakup.gstRatePercent ?? seller.gstRatePercent;
  const halfGst = docData?.taxBreakup.halfGstRatePercent ?? Number((gstRate / 2).toFixed(2));
  const hsnCode = seller.hsnCode || '6204 / 6111';
  const taxableValue =
    docData?.taxBreakup.taxableValue ??
    Number((activeOrder.subtotal / (1 + gstRate / 100)).toFixed(2));
  const gstTotal =
    docData?.taxBreakup.gstTotal ?? Number((activeOrder.subtotal - taxableValue).toFixed(2));
  const cgst = docData?.taxBreakup.cgst ?? Number((gstTotal / 2).toFixed(2));
  const sgst = docData?.taxBreakup.sgst ?? Number((gstTotal - cgst).toFixed(2));

  return (
    <div
      className="print-only-container fixed inset-0 z-50 bg-[var(--color-deep)]/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Printable order document"
      onClick={onClose}
    >
      <div
        className="print-sheet max-w-3xl w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Controls (hidden on A4 print) */}
        <div className="no-print px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-bg)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'packing-slip', label: 'Packing Slip' },
                { id: 'invoice', label: 'Tax Invoice' },
                { id: 'shipping-label', label: 'Shipping Label' },
              ] as Array<{ id: PrintDocType; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDocType(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  docType === tab.id
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                    : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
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

        {/* Printable A4 Sheet Content */}
        <div className="p-6 sm:p-8 overflow-y-auto text-[var(--color-deep)] text-xs sm:text-sm space-y-6">
          {/* 1. PACKING SLIP */}
          {docType === 'packing-slip' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--color-deep-muted)]">
                    Packing Slip
                  </p>
                  <h2 className="font-display text-3xl font-semibold mt-0.5">
                    {seller.brandName}
                  </h2>
                  <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                    {seller.address}
                  </p>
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
                  <p>Payment: {order.paymentMethod}</p>
                  <p>Total Qty: {totalUnits} units</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[var(--color-bg)] rounded-xl p-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold uppercase tracking-wider text-[11px]">Deliver To</p>
                  <p className="font-semibold">{order.shippingAddress.fullName}</p>
                  <p>Mobile: {order.shippingAddress.mobile}</p>
                  <p>{order.shippingAddress.houseFlat}</p>
                  <p>{order.shippingAddress.streetArea}</p>
                  {order.shippingAddress.landmark && (
                    <p>Landmark: {order.shippingAddress.landmark}</p>
                  )}
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.district}
                  </p>
                  <p>
                    {order.shippingAddress.state} — {order.shippingAddress.pinCode},{' '}
                    {order.shippingAddress.country}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-bold uppercase tracking-wider text-[11px]">Dispatch Info</p>
                  <p>Courier: {order.tracking.courierName}</p>
                  <p>AWB: {order.tracking.awbNumber}</p>
                  <p>Status: {order.status}</p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2 pr-2">SKU</th>
                    <th className="py-2 px-2">Item</th>
                    <th className="py-2 px-2">Colour / Size</th>
                    <th className="py-2 px-2 text-center">Qty</th>
                    <th className="py-2 pl-2 text-right">Packed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {order.items.map((item) => (
                    <tr key={item.variantSku}>
                      <td className="py-2.5 pr-2 font-medium">{item.variantSku}</td>
                      <td className="py-2.5 px-2 font-semibold">{item.name}</td>
                      <td className="py-2.5 px-2">
                        {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold">{item.quantity}</td>
                      <td className="py-2.5 pl-2 text-right">[ ]</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 2. GST TAX INVOICE */}
          {docType === 'invoice' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-2 text-center text-xs font-bold uppercase tracking-widest text-[var(--color-deep)]">
                TAX INVOICE — {seller.brandName}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
                <div className="space-y-1">
                  <h2 className="font-display text-3xl font-semibold">
                    {seller.brandName}
                  </h2>
                  <p className="text-xs text-[var(--color-deep-muted)] max-w-sm">
                    {seller.address}
                  </p>
                  {(seller.contactPhone || seller.contactEmail) && (
                    <p className="text-xs text-[var(--color-deep-muted)]">
                      {seller.contactPhone} {seller.contactEmail ? `· ${seller.contactEmail}` : ''}
                    </p>
                  )}
                  <p className="text-xs font-semibold">
                    GSTIN: {seller.gstin || 'Not configured in Settings'}
                  </p>
                </div>

                <div className="text-left sm:text-right text-xs space-y-1">
                  <p className="font-bold text-sm">Invoice #{order.orderNumber.replace('KNM', 'INV')}</p>
                  <p>Order #{order.orderNumber}</p>
                  <p>
                    Invoice Date:{' '}
                    {new Date(order.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                  <p>Payment Status: {order.paymentStatus}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-[var(--color-border)] p-3.5 space-y-1">
                  <p className="font-bold uppercase text-[11px] text-[var(--color-deep-muted)]">
                    Billed &amp; Shipped To
                  </p>
                  <p className="font-semibold">{order.customer.name}</p>
                  <p>{order.customer.mobile} · {order.customer.email}</p>
                  <p className="text-[var(--color-deep-muted)]">{order.shippingAddress.formatted}</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border)] p-3.5 space-y-1">
                  <p className="font-bold uppercase text-[11px] text-[var(--color-deep-muted)]">
                    Tax &amp; Place of Supply (Demo)
                  </p>
                  <p>Place of Supply: {order.shippingAddress.state}</p>
                  <p>
                    Apparel GST Slab: {gstRate}% (CGST {halfGst}% + SGST {halfGst}%)
                  </p>
                  <p>Default HSN Code: {hsnCode}</p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2 pr-2">Item &amp; Variant</th>
                    <th className="py-2 px-2">HSN (Demo)</th>
                    <th className="py-2 px-2 text-center">Qty</th>
                    <th className="py-2 px-2 text-right">Rate</th>
                    <th className="py-2 pl-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {order.items.map((item) => (
                    <tr key={item.variantSku}>
                      <td className="py-2.5 pr-2">
                        <p className="font-semibold">{item.name}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} ·{' '}
                          {item.variantSku}
                        </p>
                      </td>
                      <td className="py-2.5 px-2">{hsnCode.split(' ')[0]}</td>
                      <td className="py-2.5 px-2 text-center">{item.quantity}</td>
                      <td className="py-2.5 px-2 text-right">
                        {currency}
                        {item.unitPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-semibold">
                        {currency}
                        {item.lineTotal.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-full sm:w-72 space-y-1.5 text-xs border-t border-[var(--color-border)] pt-3">
                  <div className="flex justify-between">
                    <span className="text-[var(--color-deep-muted)]">Taxable Value (Excl. GST)</span>
                    <span>
                      {currency}
                      {taxableValue.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--color-deep-muted)]">CGST ({halfGst}%)</span>
                    <span>
                      {currency}
                      {cgst.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--color-deep-muted)]">SGST ({halfGst}%)</span>
                    <span>
                      {currency}
                      {sgst.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between text-[var(--color-accent)]">
                      <span>Coupon Discount ({order.couponCode ?? 'Applied'})</span>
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
                    <span className="text-[var(--color-accent)]">
                      {currency}
                      {activeOrder.total.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. SHIPPING LABEL */}
          {docType === 'shipping-label' && (
            <div className="max-w-lg mx-auto border-2 border-[var(--color-deep)] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-deep-muted)]">
                    Shipping Label
                  </p>
                  <p className="font-display text-2xl font-semibold">
                    {seller.brandName}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold uppercase">
                  {order.paymentMethod === 'COD'
                    ? `COD · ${currency}${order.total.toLocaleString('en-IN')}`
                    : 'PREPAID'}
                </span>
              </div>

              <div className="space-y-1 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
                  Ship To
                </p>
                <p className="text-sm font-bold">{order.shippingAddress.fullName}</p>
                <p className="font-semibold">Mobile: {order.shippingAddress.mobile}</p>
                <p>
                  {order.shippingAddress.houseFlat}, {order.shippingAddress.streetArea}
                </p>
                {order.shippingAddress.landmark && (
                  <p>Landmark: {order.shippingAddress.landmark}</p>
                )}
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.district},{' '}
                  {order.shippingAddress.state}
                </p>
                <p className="text-sm font-bold">
                  PIN: {order.shippingAddress.pinCode} · {order.shippingAddress.country}
                </p>
              </div>

              <div className="border-y border-[var(--color-border)] py-3 flex flex-col items-center gap-1">
                <SimulatedBarcodeSvg
                  code={
                    order.tracking.awbNumber !== 'Pending'
                      ? order.tracking.awbNumber
                      : order.orderNumber
                  }
                />
                <p className="text-xs font-bold tracking-widest">
                  AWB: {order.tracking.awbNumber}
                </p>
                <p className="text-[11px] text-[var(--color-deep-muted)]">
                  {order.tracking.courierName} · Order #{order.orderNumber}
                </p>
              </div>

              <div className="text-[11px] text-[var(--color-deep-muted)] space-y-0.5">
                <p className="font-semibold text-[var(--color-deep)]">
                  Contents: {totalUnits} Apparel {totalUnits === 1 ? 'Item' : 'Items'}
                </p>
                <p>Return / From: {seller.address}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
