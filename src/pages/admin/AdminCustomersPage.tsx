import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, MapPin, Search, ShieldOff, UserCheck } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  getAllCustomerSummaries,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  toggleCustomerActive,
  type CustomerSummary,
} from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

type CustomerTypeFilter = 'all' | 'registered' | 'guest';

export const AdminCustomersPage: React.FC = () => {
  usePageMeta('Admin — Customers', 'View registered and guest customers, delivery addresses, and order history.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const isOwner = adminUser?.role === 'owner';

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<CustomerTypeFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<CustomerSummary | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await getAllCustomerSummaries();
      setCustomers(list);
    } catch (err) {
      setCustomers([]);
      setLoadError(err instanceof Error ? err.message : 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const filtered = useMemo(() => {
    let list = customers;
    if (typeFilter === 'registered') {
      list = list.filter((c) => c.isRegistered);
    } else if (typeFilter === 'guest') {
      list = list.filter((c) => !c.isRegistered);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.mobile.toLowerCase().includes(q) ||
          (c.primaryAddress ?? c.addresses[0]?.formatted ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [customers, search, typeFilter]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) ?? null,
    [customers, selectedId]
  );

  const registeredCount = useMemo(
    () => customers.filter((c) => c.isRegistered).length,
    [customers]
  );
  const guestCount = customers.length - registeredCount;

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
          ? `${updated.name} deactivated (sign-in blocked)`
          : `${updated.name} reactivated`,
        'info'
      );
      setConfirmTarget(null);
      void loadData();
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
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Customers</span>
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
                {selectedCustomer.name}
              </h1>
              <p className="text-xs text-[var(--color-deep-muted)]">
                {selectedCustomer.email || 'No email'} · {selectedCustomer.mobile || 'No mobile'}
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

        {/* Profile & Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Account Type</p>
            <p className="text-sm sm:text-base font-bold text-[var(--color-deep)] mt-1">
              {selectedCustomer.isRegistered ? 'Registered' : 'Guest Buyer'}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Status</p>
            <p
              className={`text-sm sm:text-base font-bold mt-1 ${
                selectedCustomer.active ? 'text-[var(--color-deep)]' : 'text-[var(--color-accent)]'
              }`}
            >
              {selectedCustomer.active
                ? selectedCustomer.isRegistered
                  ? 'Active'
                  : 'Guest'
                : 'Deactivated'}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">
              {selectedCustomer.isRegistered ? 'Joined' : 'First Order'}
            </p>
            <p className="text-sm font-bold text-[var(--color-deep)] mt-1">
              {new Date(selectedCustomer.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
            <p className="text-xs text-[var(--color-deep-muted)]">Total Orders</p>
            <p className="text-sm sm:text-base font-bold text-[var(--color-deep)] mt-1">
              {selectedCustomer.orderCount}
            </p>
          </div>
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 col-span-2 sm:col-span-1">
            <p className="text-xs text-[var(--color-deep-muted)]">Total Spent</p>
            <p className="text-sm sm:text-base font-bold text-[var(--color-accent)] mt-1">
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
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[var(--color-deep)]">
                      {addr.fullName} {addr.label ? `(${addr.label})` : ''}
                    </p>
                    {addr.isDefault && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[10px] font-bold text-[var(--color-deep)]">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--color-deep)]">{addr.mobile}</p>
                  <p className="text-[var(--color-deep-muted)]">
                    <strong>House / Flat:</strong> {addr.houseFlat || '—'} ·{' '}
                    <strong>Street / Area:</strong> {addr.streetArea || '—'}
                  </p>
                  {addr.landmark && (
                    <p className="text-[var(--color-deep-muted)]">
                      <strong>Landmark:</strong> {addr.landmark}
                    </p>
                  )}
                  <p className="text-[var(--color-deep-muted)]">
                    {addr.city}
                    {addr.district ? `, ${addr.district}` : ''}, {addr.state} - {addr.pinCode},{' '}
                    {addr.country}
                  </p>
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
              <table className="w-full min-w-[700px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2.5 px-3 font-semibold">Order #</th>
                    <th className="py-2.5 px-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Items</th>
                    <th className="py-2.5 px-3 font-semibold">Payment</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {selectedCustomer.orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2.5 px-3 font-bold text-[var(--color-deep)] whitespace-nowrap">
                        {ord.orderNumber}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--color-deep-muted)]">
                        <ul className="space-y-0.5">
                          {ord.items.map((i, idx) => (
                            <li key={`${i.variantSku}-${idx}`}>
                              <span className="text-[var(--color-deep)] font-medium">{i.name}</span>{' '}
                              ({i.colour}, {SIZE_DISPLAY_LABELS[i.size] ?? i.size} × {i.quantity})
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[var(--color-deep)]">{ord.paymentMethod}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {ord.paymentStatus}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ord.status === 'Pending' ||
                            ord.status === 'Cancelled' ||
                            ord.status === 'Refunded'
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                              : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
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
          message={`Deactivate "${confirmTarget?.name ?? ''}"? Their account will be signed out and blocked from signing in on /account until reactivated.`}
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
            {customers.length} total ({registeredCount} registered · {guestCount} guest) from the
            live database.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as CustomerTypeFilter)}
            aria-label="Filter by customer type"
            className="px-3 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
          >
            <option value="all">All Customers ({customers.length})</option>
            <option value="registered">Registered ({registeredCount})</option>
            <option value="guest">Guest Buyers ({guestCount})</option>
          </select>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, mobile, address…"
              aria-label="Search customers"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
            />
          </div>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading customers…</p>
        ) : loadError && customers.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-accent)]">
              Unable to load customers
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              No customers yet
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Registered buyers and guest checkout customers will appear here automatically.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              No matching customers
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Try a different search query or customer type filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTypeFilter('all');
              }}
              className="px-4 py-2 rounded-full border border-[var(--color-deep)] text-xs font-semibold text-[var(--color-deep)] cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Mobile</th>
                  <th className="py-3 px-3 font-semibold">Delivery Address</th>
                  <th className="py-3 px-3 font-semibold">Total Orders</th>
                  <th className="py-3 px-3 font-semibold">Total Spent</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filtered.map((cust) => {
                  const address = cust.primaryAddress || cust.addresses[0]?.formatted || '';
                  return (
                    <tr key={cust.id} className="hover:bg-[var(--color-bg)]/45">
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-[var(--color-deep)]">{cust.name}</p>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[10px] font-semibold text-[var(--color-deep-muted)]">
                            {cust.isRegistered ? 'Registered' : 'Guest'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {cust.email || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">{cust.mobile || '—'}</td>
                      <td className="py-3 px-3 text-xs text-[var(--color-deep-muted)] max-w-[260px]">
                        <p className="truncate" title={address || undefined}>
                          {address || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-semibold">{cust.orderCount}</td>
                      <td className="py-3 px-3 font-bold text-[var(--color-accent)] whitespace-nowrap">
                        {currency}
                        {cust.totalSpent.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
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
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedId(cust.id)}
                          className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
