import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Save, Tag, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  createCoupon,
  deleteCoupon,
  getCategories,
  getCoupons,
  getProducts,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateCoupon,
} from '@/services';
import type { Category, Coupon, Product, TieredOfferRule } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AdminOffersPage: React.FC = () => {
  usePageMeta('Admin — Offers & Coupons', 'Manage coupons, BOGO rules, and tiered discounts.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const canEdit = canEditModule(adminUser, 'offers');

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<Coupon['type']>('percentage');
  const [value, setValue] = useState('10');
  const [minOrderValue, setMinOrderValue] = useState('999');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [usageLimit, setUsageLimit] = useState('500');
  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [showOnProductPage, setShowOnProductPage] = useState(true);
  const [showInAnnouncementBar, setShowInAnnouncementBar] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [applicableCategoryIds, setApplicableCategoryIds] = useState<string[]>([]);
  const [applicableProductIds, setApplicableProductIds] = useState<string[]>([]);
  const [tieredRules, setTieredRules] = useState<TieredOfferRule[]>([
    { minQty: 2, discountPercent: 10 },
    { minQty: 3, discountPercent: 15 },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);

  const loadData = useCallback(async () => {
    const [cpns, cats, prods] = await Promise.all([
      getCoupons(true),
      getCategories(true),
      getProducts({ includeDisabled: true }),
    ]);
    setCoupons(cpns);
    setCategories(cats);
    setProducts(prods);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const openNewForm = () => {
    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(now.getMonth() + 1);
    setEditing(null);
    setCode('');
    setTitle('');
    setDescription('');
    setType('percentage');
    setValue('15');
    setMinOrderValue('999');
    setMaxDiscount('500');
    setUsageLimit('500');
    setStartDate(toDateTimeLocal(now.toISOString()));
    setExpiryDate(toDateTimeLocal(nextMonth.toISOString()));
    setFirstOrderOnly(false);
    setShowOnProductPage(true);
    setShowInAnnouncementBar(false);
    setEnabled(true);
    setApplicableCategoryIds([]);
    setApplicableProductIds([]);
    setTieredRules([
      { minQty: 2, discountPercent: 10 },
      { minQty: 3, discountPercent: 15 },
    ]);
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (cpn: Coupon) => {
    setEditing(cpn);
    setCode(cpn.code);
    setTitle(cpn.title);
    setDescription(cpn.description);
    setType(cpn.type);
    setValue(String(cpn.value));
    setMinOrderValue(String(cpn.minOrderValue));
    setMaxDiscount(cpn.maxDiscount ? String(cpn.maxDiscount) : '');
    setUsageLimit(String(cpn.usageLimit));
    setStartDate(toDateTimeLocal(cpn.startDate));
    setExpiryDate(toDateTimeLocal(cpn.expiryDate));
    setFirstOrderOnly(cpn.firstOrderOnly);
    setShowOnProductPage(cpn.showOnProductPage !== false);
    setShowInAnnouncementBar(Boolean(cpn.showInAnnouncementBar));
    setEnabled(cpn.enabled);
    setApplicableCategoryIds(cpn.applicableCategoryIds ?? []);
    setApplicableProductIds(cpn.applicableProductIds ?? []);
    setTieredRules(
      cpn.tieredRules?.length
        ? cpn.tieredRules
        : [
            { minQty: 2, discountPercent: 10 },
            { minQty: 3, discountPercent: 15 },
          ]
    );
    setError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);

    try {
      const startIso = startDate ? new Date(startDate).toISOString() : '';
      const expiryIso = expiryDate ? new Date(expiryDate).toISOString() : '';
      const payload: Omit<Coupon, 'id'> = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        description: description.trim() || title.trim(),
        type,
        value: Number(value) || 0,
        minOrderValue: Math.max(0, Number(minOrderValue) || 0),
        maxDiscount:
          type === 'percentage' && maxDiscount.trim()
            ? Math.max(1, Number(maxDiscount))
            : undefined,
        usageLimit: Math.max(1, Math.floor(Number(usageLimit) || 1)),
        usedCount: editing?.usedCount ?? 0,
        startDate: startIso,
        expiryDate: expiryIso,
        firstOrderOnly,
        applicableCategoryIds:
          applicableCategoryIds.length > 0 ? applicableCategoryIds : undefined,
        applicableProductIds:
          applicableProductIds.length > 0 ? applicableProductIds : undefined,
        tieredRules: type === 'tiered' ? tieredRules : undefined,
        showOnProductPage,
        showInAnnouncementBar,
        enabled,
      };

      if (editing) {
        await updateCoupon(editing.id, payload);
        await logAdminActivity({
          module: 'offers',
          action: 'Updated Offer',
          itemChanged: `${payload.code} (${payload.type})`,
        });
        showToast(`Updated offer ${payload.code}`, 'success');
      } else {
        await createCoupon(payload);
        await logAdminActivity({
          module: 'offers',
          action: 'Created Offer',
          itemChanged: `${payload.code} (${payload.type})`,
        });
        showToast(`Created offer ${payload.code}`, 'success');
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save offer.';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleToggleEnabled = async (cpn: Coupon) => {
    if (!canEdit) return;
    const nextEnabled = !cpn.enabled;
    try {
      await updateCoupon(cpn.id, { enabled: nextEnabled });
      await logAdminActivity({
        module: 'offers',
        action: nextEnabled ? 'Activated Offer' : 'Deactivated Offer',
        itemChanged: cpn.code,
      });
      showToast(`${cpn.code} ${nextEnabled ? 'activated' : 'deactivated'}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update offer.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    try {
      await deleteCoupon(deleteTarget.id);
      await logAdminActivity({
        module: 'offers',
        action: 'Deleted Offer',
        itemChanged: deleteTarget.code,
      });
      showToast(`Deleted offer ${deleteTarget.code}`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete offer.', 'error');
      setDeleteTarget(null);
    }
  };

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Offers &amp; Coupons
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Manage percentage/fixed coupons, product &amp; category Buy 1 Get 1 rules, and
            automatic tiered bundle offers.
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Create Offer / Coupon</span>
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
            View-Only Access
          </span>
        )}
      </div>

      {/* Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5 shadow-xs"
          noValidate
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              {editing ? `Edit Offer: ${editing.code}` : 'New Offer or Coupon'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close offer form"
              className="p-1.5 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <p className="px-3.5 py-2 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-semibold">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Offer / Coupon Code *</label>
              <input
                type="text"
                disabled={!canEdit}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. FESTIVE20"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm uppercase font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Offer Type *</label>
              <select
                disabled={!canEdit}
                value={type}
                onChange={(e) => setType(e.target.value as Coupon['type'])}
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              >
                <option value="percentage">Percentage Coupon (%)</option>
                <option value="fixed">Fixed Amount Coupon ({currency})</option>
                <option value="bogo">Buy 1 Get 1 (Auto in Bag)</option>
                <option value="tiered">Tiered Multi-Buy (Auto in Bag)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Title *</label>
              <input
                type="text"
                disabled={!canEdit}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 20% Off Festive Sale"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Description</label>
            <input
              type="text"
              disabled={!canEdit}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown to customers on product pages and cart"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
            />
          </div>

          {type === 'tiered' ? (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Tiered Quantity Rules
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTieredRules((prev) => [...prev, { minQty: 4, discountPercent: 20 }])
                  }
                  className="px-3 py-1 rounded-full border border-[var(--color-deep)] text-xs font-semibold cursor-pointer"
                >
                  + Add Tier
                </button>
              </div>
              {tieredRules.map((rule, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                  <span>Buy</span>
                  <input
                    type="number"
                    min={2}
                    value={rule.minQty}
                    onChange={(e) =>
                      setTieredRules((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, minQty: Math.max(2, Number(e.target.value) || 2) } : r
                        )
                      )
                    }
                    className="w-16 px-2 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-center font-bold"
                  />
                  <span>items → get</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={rule.discountPercent}
                    onChange={(e) =>
                      setTieredRules((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? {
                                ...r,
                                discountPercent: Math.max(
                                  1,
                                  Math.min(99, Number(e.target.value) || 1)
                                ),
                              }
                            : r
                        )
                      )
                    }
                    className="w-16 px-2 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-center font-bold"
                  />
                  <span>% off</span>
                  {tieredRules.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTieredRules((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--color-accent)] hover:underline ml-2 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {type !== 'bogo' && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {type === 'percentage' ? 'Discount % (1–100) *' : `Discount Amount (${currency}) *`}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={type === 'percentage' ? 100 : undefined}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Min Order Value ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderValue}
                  onChange={(e) => setMinOrderValue(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>

              {type === 'percentage' && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Max Discount Cap ({currency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="No cap"
                    value={maxDiscount}
                    onChange={(e) => setMaxDiscount(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">Usage Limit *</label>
                <input
                  type="number"
                  min={1}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>
            </div>
          )}

          {/* Start & Expiry Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Start Date &amp; Time *</label>
              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Expiry Date &amp; Time *</label>
              <input
                type="datetime-local"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
          </div>

          {/* Scope for BOGO / Product-wise / Category-wise */}
          {type === 'bogo' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-4">
              <div>
                <p className="text-xs font-bold mb-2">
                  Category-Wise Scope (leave empty for storewide)
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {categories.map((cat) => (
                    <label key={cat.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applicableCategoryIds.includes(cat.id)}
                        onChange={() =>
                          toggleId(applicableCategoryIds, cat.id, setApplicableCategoryIds)
                        }
                        className="accent-[var(--color-primary)]"
                      />
                      <span>{cat.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold mb-2">
                  Product-Wise Scope (optional)
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {products.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applicableProductIds.includes(p.id)}
                        onChange={() =>
                          toggleId(applicableProductIds, p.id, setApplicableProductIds)
                        }
                        className="accent-[var(--color-primary)]"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Flags */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              <span className="font-semibold">Active</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={firstOrderOnly}
                onChange={(e) => setFirstOrderOnly(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              <span className="font-semibold">First-order only</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={showOnProductPage}
                onChange={(e) => setShowOnProductPage(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              <span className="font-semibold">Show on product pages</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={showInAnnouncementBar}
                onChange={(e) => setShowInAnnouncementBar(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              <span className="font-semibold">Show in announcement bar</span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-6 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{editing ? 'Save Offer' : 'Create Offer'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Offers Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading offers…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Code &amp; Title</th>
                  <th className="py-3 px-3 font-semibold">Rule</th>
                  <th className="py-3 px-3 font-semibold">Window</th>
                  <th className="py-3 px-3 font-semibold">Usage</th>
                  <th className="py-3 px-3 font-semibold">Storefront</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {coupons.map((cpn) => {
                  const now = Date.now();
                  const startsFuture = now < new Date(cpn.startDate).getTime();
                  const expired = now > new Date(cpn.expiryDate).getTime();

                  return (
                    <tr key={cpn.id} className="hover:bg-[var(--color-bg)]/45">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Tag className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                          <span className="font-bold text-[var(--color-deep)]">{cpn.code}</span>
                          {cpn.firstOrderOnly && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--color-bg)] text-[10px] font-semibold">
                              1st Order
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
                          {cpn.title}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-xs">
                        {cpn.type === 'percentage' && (
                          <span>
                            {cpn.value}% OFF
                            {cpn.maxDiscount ? ` (max ${currency}${cpn.maxDiscount})` : ''}
                          </span>
                        )}
                        {cpn.type === 'fixed' && (
                          <span>
                            Flat {currency}
                            {cpn.value} OFF
                          </span>
                        )}
                        {cpn.type === 'bogo' && <span>Buy 1 Get 1 Free (Auto)</span>}
                        {cpn.type === 'tiered' && (
                          <span>
                            {cpn.tieredRules
                              ?.map((r) => `Buy ${r.minQty}: ${r.discountPercent}%`)
                              .join(' · ') ?? 'Tiered Auto'}
                          </span>
                        )}
                        {cpn.minOrderValue > 0 && (
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            Min {currency}
                            {cpn.minOrderValue.toLocaleString('en-IN')}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                        <p>
                          Start:{' '}
                          {new Date(cpn.startDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                        <p className="text-[var(--color-deep-muted)]">
                          End:{' '}
                          {new Date(cpn.expiryDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                        {startsFuture && (
                          <span className="text-[10px] font-bold text-[var(--color-accent)]">
                            Scheduled (Future)
                          </span>
                        )}
                        {expired && (
                          <span className="text-[10px] font-bold text-[var(--color-accent)]">
                            Expired
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                        {cpn.usedCount} / {cpn.usageLimit}
                      </td>

                      <td className="py-3 px-3 text-[11px] text-[var(--color-deep-muted)]">
                        {cpn.showOnProductPage !== false && <p>Product pages</p>}
                        {cpn.showInAnnouncementBar && <p>Announcement bar</p>}
                        {cpn.showOnProductPage === false && !cpn.showInAnnouncementBar && 'Hidden'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => void handleToggleEnabled(cpn)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            canEdit ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            cpn.enabled
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                              : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                          }`}
                        >
                          {cpn.enabled ? 'Active' : 'Inactive'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(cpn)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{canEdit ? 'Edit' : 'View'}</span>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cpn)}
                              aria-label={`Delete ${cpn.code}`}
                              className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Offer"
        message={`Delete "${deleteTarget?.code ?? ''}"? Customers will no longer see or apply this offer.`}
        confirmLabel="Delete Offer"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
