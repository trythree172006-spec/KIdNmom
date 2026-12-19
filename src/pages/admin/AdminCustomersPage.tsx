import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, MapPin, Search, ShieldOff, UserCheck } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  getAllCustomerSummaries,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  toggleCustomerActive,
  type CustomerSummary,
} from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

export const AdminCustomersPage: React.FC = () => {
  usePageMeta('Admin — Customers', 'View customer purchase history, addresses, and account status.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const isOwner = adminUser?.role === 'owner';

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<CustomerSummary | null>(null);

  const loadData = useCallback(async () => {
    const list = await getAllCustomerSummaries();
    setCustomers(list);
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const selectedCustomer = useMemo(
    () =>
      customers.find(
        (c) => c.email.toLowerCase() === (selectedEmail ?? '').toLowerCase()
      ) ?? null,
    [customers, selectedEmail]
  );

  const handleToggleAccount = async (target: CustomerSummary) => {
    if (!isOwner || !target.isRegistered) return;
    try {
      const updated = await toggleCustomerActive(target.id);
      await logAdminActivity({
        module: 'customers',
        action: updated.active === false ? 'Deactivated Customer' : 'Reactivated Customer',
        itemChanged: `${updated.name} (${updated.email})`,
      });
      showToast(
        updated.active === false
          ? `${updated.name} deactivated (demo login blocked)`
          : `${updated.name} reactivated`,
        'info'
      );
      setConfirmTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update customer', 'error');
    }
  };

  if (selectedCustomer) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedEmail(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Customers</span>
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
                {selectedCustomer.name}
              </h1>
              <p className="text-xs text-[var(--color-deep-muted)]">
                {selectedCustomer.email} · {selectedCustomer.mobile}
              </p>
            </div>
          </div>

          {isOwner && selectedCustomer.isRegistered && (
            <button
              type="button"
              onClick={() =>
                selectedCustomer.active
                  ? setConfirmTarget(selectedCustomer)
                  : void handleToggleAccount(selectedCustomer)
              }
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                selectedCustomer.active
                  ? 'border border-[var(--color-accent)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]'
                  : 'bg-[var(--color-primary)] text-[var(--color-card)]'
              }`}
            >
              {selectedCustomer.active ? (
                <>
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>Deactivate Account</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Reactivate Account</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Account Type</p>
            <p className="text-base font-bold mt-1">
              {selectedCustomer.isRegistered ? 'Registered' : 'Guest Buyer'}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Status</p>
            <p
              className={`text-base font-bold mt-1 ${
                selectedCustomer.active ? 'text-[var(--color-deep)]' : 'text-[var(--color-accent)]'
              }`}
            >
              {selectedCustomer.active ? 'Active' : 'Deactivated'}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Orders</p>
            <p className="text-base font-bold mt-1">{selectedCustomer.orderCount}</p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Total Spent</p>
            <p className="text-base font-bold text-[var(--color-accent)] mt-1">
              {currency}
              {selectedCustomer.totalSpent.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Addresses */}
        <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Saved &amp; Delivery Addresses ({selectedCustomer.addresses.length})
            </h2>
          </div>

          {selectedCustomer.addresses.length === 0 ? (
            <p className="text-xs text-[var(--color-deep-muted)]">No addresses recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {selectedCustomer.addresses.map((addr, i) => (
                <div
                  key={addr.id ?? i}
                  className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-3.5 space-y-1"
                >
                  <p className="font-bold">
                    {addr.fullName} {addr.label ? `(${addr.label})` : ''}
                  </p>
                  <p>{addr.mobile}</p>
                  <p className="text-[var(--color-deep-muted)]">{addr.formatted}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Order History */}
        <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
            Order History ({selectedCustomer.orders.length})
          </h2>

          {selectedCustomer.orders.length === 0 ? (
            <p className="text-xs text-[var(--color-deep-muted)]">No orders placed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2.5 px-3 font-semibold">Order #</th>
                    <th className="py-2.5 px-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Items</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {selectedCustomer.orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2.5 px-3 font-bold">{ord.orderNumber}</td>
                      <td className="py-2.5 px-3">
                        {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--color-deep-muted)]">
                        {ord.items.map((i) => `${i.name} (${i.size} × ${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{ord.status}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-[var(--color-accent)]">
                        {currency}
                        {ord.total.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <ConfirmDialog
          open={Boolean(confirmTarget)}
          title="Deactivate Customer Account"
          message={`Deactivate "${confirmTarget?.name ?? ''}"? Their demo account will be blocked from signing in on /account until reactivated.`}
          confirmLabel="Deactivate Account"
          onConfirm={() => confirmTarget && void handleToggleAccount(confirmTarget)}
          onCancel={() => setConfirmTarget(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Customers
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            {customers.length} customers across registered demo accounts and checkout orders.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or mobile…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm"
          />
        </div>
      </div>

      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-3 font-semibold">Mobile</th>
                <th className="py-3 px-3 font-semibold">Orders</th>
                <th className="py-3 px-3 font-semibold">Total Spent</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-4 text-right font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {filtered.map((cust) => (
                <tr key={cust.email} className="hover:bg-[var(--color-bg)]/45">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[var(--color-deep)]">{cust.name}</p>
                    <p className="text-[11px] text-[var(--color-deep-muted)]">{cust.email}</p>
                  </td>
                  <td className="py-3 px-3 text-xs">{cust.mobile}</td>
                  <td className="py-3 px-3 font-semibold">{cust.orderCount}</td>
                  <td className="py-3 px-3 font-bold text-[var(--color-accent)]">
                    {currency}
                    {cust.totalSpent.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        cust.active
                          ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      }`}
                    >
                      {cust.active
                        ? cust.isRegistered
                          ? 'Active'
                          : 'Guest'
                        : 'Deactivated'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedEmail(cust.email)}
                      className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
