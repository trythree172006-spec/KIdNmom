import React, { useCallback, useEffect, useState } from 'react';
import { Info, Save, Truck } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  assignCourierAndGenerateAwb,
  canEditModule,
  getOrders,
  getSettings,
  getShippingSettings,
  logAdminActivity,
  scheduleOrderPickup,
  SIMULATED_SHIPROCKET_COURIERS,
  STORE_UPDATED_EVENT,
  updateShippingSettings,
} from '@/services';
import type { Order } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

export const AdminShippingPage: React.FC = () => {
  usePageMeta('Admin — Shipping', 'Shipping charges, free-shipping rules, and demo Shiprocket dispatches.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'shipping');

  const [shippingCharge, setShippingCharge] = useState('99');
  const [freeThreshold, setFreeThreshold] = useState('1499');
  const [estimatedDeliveryText, setEstimatedDeliveryText] = useState('');
  const [serviceableLocations, setServiceableLocations] = useState('');
  const [shippingRules, setShippingRules] = useState('');
  const [currency, setCurrency] = useState('₹');
  const [saving, setSaving] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedCouriers, setSelectedCouriers] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    const [loadedSettings, loadedShipping, loadedOrders] = await Promise.all([
      getSettings(),
      getShippingSettings().catch(() => null),
      getOrders(),
    ]);
    setShippingCharge(String(loadedShipping?.shippingCharge ?? loadedSettings.shippingCharge));
    setFreeThreshold(
      String(loadedShipping?.freeShippingThreshold ?? loadedSettings.freeShippingThreshold)
    );
    setEstimatedDeliveryText(
      loadedShipping?.estimatedDeliveryText || loadedSettings.estimatedDeliveryText
    );
    setServiceableLocations(
      loadedShipping?.serviceableLocations ||
        loadedSettings.serviceableLocations ||
        'All serviceable Indian PIN codes'
    );
    setShippingRules(
      loadedShipping?.shippingRules ||
        loadedSettings.shippingRules ||
        'Orders dispatch within 24–48 business hours. Free standard shipping applies automatically above the configured threshold.'
    );
    setCurrency(loadedSettings.currencySymbol);
    setOrders(loadedOrders);
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const chargeNum = Math.max(0, Math.round(Number(shippingCharge) || 0));
    const thresholdNum = Math.max(0, Math.round(Number(freeThreshold) || 0));

    setSaving(true);
    try {
      await updateShippingSettings({
        shippingCharge: chargeNum,
        freeShippingThreshold: thresholdNum,
        estimatedDeliveryText: estimatedDeliveryText.trim() || '3–6 business days',
        serviceableLocations: serviceableLocations.trim(),
        shippingRules: shippingRules.trim(),
      });
      await logAdminActivity({
        module: 'shipping',
        action: 'Updated Shipping Rules',
        itemChanged: `Charge ${currency}${chargeNum}, Free ≥ ${currency}${thresholdNum}`,
      });
      showToast('Shipping rules saved — storefront cart & checkout updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save shipping rules.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAwb = async (ord: Order) => {
    if (!canEdit) return;
    const courier = selectedCouriers[ord.orderNumber] ?? SIMULATED_SHIPROCKET_COURIERS[0];
    try {
      const updated = await assignCourierAndGenerateAwb(ord.orderNumber, courier);
      await logAdminActivity({
        module: 'shipping',
        action: 'Generated Demo AWB',
        itemChanged: `${ord.orderNumber} → ${updated.tracking.awbNumber} (${courier})`,
      });
      showToast(`Generated Demo AWB ${updated.tracking.awbNumber}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate AWB', 'error');
    }
  };

  const handleSchedulePickup = async (ord: Order) => {
    if (!canEdit) return;
    try {
      await scheduleOrderPickup(ord.orderNumber);
      await logAdminActivity({
        module: 'shipping',
        action: 'Scheduled Demo Pickup',
        itemChanged: `${ord.orderNumber} (${ord.tracking.awbNumber})`,
      });
      showToast(`Pickup scheduled for ${ord.orderNumber} (Demo)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not schedule pickup', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Shipping &amp; Dispatch
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Configure storefront shipping rates &amp; manage simulated courier dispatches.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)] self-start sm:self-auto">
          <Info className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          Demo: Shiprocket is connected in Phase 5
        </span>
      </div>

      {!canEdit && (
        <div className="rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 text-xs font-semibold text-[var(--color-deep)]">
          View-only permission: shipping rules and pickup scheduling are disabled.
        </div>
      )}

      {/* Shipping Rules Form */}
      <form
        onSubmit={(e) => void handleSaveRules(e)}
        className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
            Storefront Shipping Rules
          </h2>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving…' : 'Save Shipping Rules'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Standard Shipping Charge ({currency})
            </label>
            <input
              type="number"
              min={0}
              disabled={!canEdit}
              value={shippingCharge}
              onChange={(e) => setShippingCharge(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Free-Shipping Threshold ({currency})
            </label>
            <input
              type="number"
              min={0}
              disabled={!canEdit}
              value={freeThreshold}
              onChange={(e) => setFreeThreshold(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Estimated Delivery Text
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={estimatedDeliveryText}
              onChange={(e) => setEstimatedDeliveryText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Delivery Locations</label>
            <input
              type="text"
              disabled={!canEdit}
              value={serviceableLocations}
              onChange={(e) => setServiceableLocations(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Shipping Rules &amp; Notes</label>
            <input
              type="text"
              disabled={!canEdit}
              value={shippingRules}
              onChange={(e) => setShippingRules(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
            />
          </div>
        </div>
      </form>

      {/* Shipments Table */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Shipments &amp; Courier Queue (Demo)
            </h2>
          </div>
          <span className="text-xs text-[var(--color-deep-muted)]">
            {orders.length} total orders
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                <th className="py-3 px-3 font-semibold">Order</th>
                <th className="py-3 px-3 font-semibold">Destination</th>
                <th className="py-3 px-3 font-semibold">Courier (Demo)</th>
                <th className="py-3 px-3 font-semibold">AWB Number</th>
                <th className="py-3 px-3 font-semibold">Pickup / Order Status</th>
                {canEdit && <th className="py-3 px-3 text-right font-semibold">Quick Dispatch</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {orders.map((ord) => {
                const hasAwb =
                  ord.tracking.awbNumber &&
                  ord.tracking.awbNumber !== 'Pending' &&
                  ord.tracking.awbNumber !== 'N/A';
                const canDispatch = ord.status !== 'Cancelled' && ord.status !== 'Refunded';

                return (
                  <tr key={ord.id} className="hover:bg-[var(--color-bg)]/45">
                    <td className="py-3 px-3 font-semibold whitespace-nowrap">
                      <p>{ord.orderNumber}</p>
                      <p className="text-[11px] font-normal text-[var(--color-deep-muted)]">
                        {ord.customer.name}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <p className="font-medium">
                        {ord.shippingAddress.city}, {ord.shippingAddress.state}
                      </p>
                      <p className="text-[11px] text-[var(--color-deep-muted)]">
                        PIN {ord.shippingAddress.pinCode}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      {canEdit && canDispatch ? (
                        <select
                          value={
                            selectedCouriers[ord.orderNumber] ??
                            (SIMULATED_SHIPROCKET_COURIERS.includes(ord.tracking.courierName)
                              ? ord.tracking.courierName
                              : SIMULATED_SHIPROCKET_COURIERS[0])
                          }
                          onChange={(e) =>
                            setSelectedCouriers((prev) => ({
                              ...prev,
                              [ord.orderNumber]: e.target.value,
                            }))
                          }
                          aria-label={`Select courier for ${ord.orderNumber}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs"
                        >
                          {SIMULATED_SHIPROCKET_COURIERS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{ord.tracking.courierName}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                      {ord.tracking.awbNumber}
                    </td>
                    <td className="py-3 px-3 text-xs whitespace-nowrap">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] font-semibold mr-1.5">
                        {ord.status}
                      </span>
                      <span className="text-[11px] text-[var(--color-deep-muted)]">
                        {ord.tracking.pickupStatus}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                        {canDispatch ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleGenerateAwb(ord)}
                              className="px-3 py-1 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              {hasAwb ? 'Regen AWB' : 'Generate AWB'}
                            </button>
                            <button
                              type="button"
                              disabled={!hasAwb}
                              onClick={() => void handleSchedulePickup(ord)}
                              className="px-3 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            >
                              Schedule Pickup
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-[var(--color-deep-muted)]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
