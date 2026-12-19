import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Mail, MessageSquare, Save } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  getBackInStockRequests,
  getEnquiries,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateBackInStockStatus,
  updateEnquiryStatus,
} from '@/services';
import type { BackInStockRequest, ContactEnquiry } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

type InboxTab = 'contact' | 'back-in-stock';
type StatusFilter = 'all' | 'New' | 'Replied' | 'Closed';

export const AdminEnquiriesPage: React.FC = () => {
  usePageMeta('Admin — Enquiries Inbox', 'Manage customer contact messages and back-in-stock alerts.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'enquiries');

  const [tab, setTab] = useState<InboxTab>('contact');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [backInStock, setBackInStock] = useState<BackInStockRequest[]>([]);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    const [enqs, bis] = await Promise.all([
      getEnquiries(),
      getBackInStockRequests(),
    ]);
    setEnquiries(enqs);
    setBackInStock(bis);
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const newContactCount = useMemo(
    () => enquiries.filter((e) => e.status === 'New').length,
    [enquiries]
  );
  const newBisCount = useMemo(
    () => backInStock.filter((b) => (b.status ?? 'New') === 'New').length,
    [backInStock]
  );

  const filteredEnquiries = useMemo(
    () =>
      statusFilter === 'all'
        ? enquiries
        : enquiries.filter((e) => e.status === statusFilter),
    [enquiries, statusFilter]
  );

  const filteredBis = useMemo(
    () =>
      statusFilter === 'all'
        ? backInStock
        : backInStock.filter((b) => (b.status ?? 'New') === statusFilter),
    [backInStock, statusFilter]
  );

  const handleSaveEnquiry = async (
    enq: ContactEnquiry,
    nextStatus: ContactEnquiry['status']
  ) => {
    if (!canEdit) return;
    const note = noteDrafts[enq.id] ?? enq.internalNote ?? '';
    await updateEnquiryStatus(enq.id, nextStatus, note);
    await logAdminActivity({
      module: 'enquiries',
      action: `Enquiry → ${nextStatus}`,
      itemChanged: `${enq.name} (${enq.subject})`,
    });
    showToast(`Enquiry marked ${nextStatus}`, 'success');
  };

  const handleSaveBis = async (
    item: BackInStockRequest,
    nextStatus: NonNullable<BackInStockRequest['status']>
  ) => {
    if (!canEdit) return;
    const note = noteDrafts[item.id] ?? item.internalNote ?? '';
    await updateBackInStockStatus(item.id, nextStatus, note);
    await logAdminActivity({
      module: 'enquiries',
      action: `Restock Alert → ${nextStatus}`,
      itemChanged: `${item.productName} (${item.size}, ${item.colour})`,
    });
    showToast(`Restock alert marked ${nextStatus}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Enquiries Inbox
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Contact-form submissions and back-in-stock requests from the storefront.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('contact')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
              tab === 'contact'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Contact Messages ({enquiries.length})</span>
            {newContactCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px]">
                {newContactCount} New
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('back-in-stock')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
              tab === 'back-in-stock'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Back-in-Stock ({backInStock.length})</span>
            {newBisCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px]">
                {newBisCount} New
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(['all', 'New', 'Replied', 'Closed'] as StatusFilter[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              statusFilter === st
                ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            {st === 'all' ? 'All Statuses' : st}
          </button>
        ))}
      </div>

      {/* Contact Messages */}
      {tab === 'contact' && (
        <div className="space-y-4">
          {filteredEnquiries.length === 0 ? (
            <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-deep-muted)]">
              No contact enquiries in this view yet. Submit one from /contact on the storefront to
              test.
            </div>
          ) : (
            filteredEnquiries.map((enq) => {
              const noteVal = noteDrafts[enq.id] ?? enq.internalNote ?? '';
              return (
                <article
                  key={enq.id}
                  className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--color-deep)]">
                          {enq.subject}
                        </h2>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            enq.status === 'New'
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                              : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          }`}
                        >
                          {enq.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                        From <strong>{enq.name}</strong> · {enq.email} · {enq.mobile} ·{' '}
                        {new Date(enq.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <a
                      href={`mailto:${encodeURIComponent(enq.email)}?subject=${encodeURIComponent(
                        `Re: ${enq.subject}`
                      )}`}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold hover:opacity-90"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Reply by email</span>
                    </a>
                  </div>

                  <p className="text-xs sm:text-sm bg-[var(--color-bg)] rounded-xl p-3.5 text-[var(--color-deep)]">
                    {enq.message}
                  </p>

                  {canEdit && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [enq.id]: e.target.value }))
                        }
                        placeholder="Internal staff note…"
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                      />
                      <select
                        value={enq.status}
                        onChange={(e) =>
                          void handleSaveEnquiry(
                            enq,
                            e.target.value as ContactEnquiry['status']
                          )
                        }
                        aria-label="Enquiry status"
                        className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold"
                      >
                        <option value="New">New</option>
                        <option value="Replied">Replied</option>
                        <option value="Closed">Closed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleSaveEnquiry(enq, enq.status)}
                        className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Note</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Back-in-Stock Requests */}
      {tab === 'back-in-stock' && (
        <div className="space-y-4">
          {filteredBis.length === 0 ? (
            <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-deep-muted)]">
              No back-in-stock alerts yet. Click &ldquo;Notify me when back in stock&rdquo; on an
              out-of-stock product on the storefront to test.
            </div>
          ) : (
            filteredBis.map((item) => {
              const currentStatus = item.status ?? 'New';
              const noteVal = noteDrafts[item.id] ?? item.internalNote ?? '';
              const isEmail = item.emailOrMobile.includes('@');

              return (
                <article
                  key={item.id}
                  className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--color-deep)]">
                          {item.productName}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-bold">
                          {item.colour} · {item.size}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            currentStatus === 'New'
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                              : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
                          }`}
                        >
                          {currentStatus}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                        Customer Contact: <strong>{item.emailOrMobile}</strong> ·{' '}
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    {isEmail && (
                      <a
                        href={`mailto:${encodeURIComponent(
                          item.emailOrMobile
                        )}?subject=${encodeURIComponent(
                          `Back in Stock: ${item.productName} (${item.size})`
                        )}`}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Reply by email</span>
                      </a>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Internal note…"
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                      />
                      <select
                        value={currentStatus}
                        onChange={(e) =>
                          void handleSaveBis(
                            item,
                            e.target.value as NonNullable<BackInStockRequest['status']>
                          )
                        }
                        aria-label="Restock alert status"
                        className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold"
                      >
                        <option value="New">New</option>
                        <option value="Replied">Replied</option>
                        <option value="Closed">Closed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleSaveBis(item, currentStatus)}
                        className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Note</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
