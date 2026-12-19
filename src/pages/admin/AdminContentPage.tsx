import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  createBanner,
  deleteBanner,
  getBanners,
  getFaqs,
  getHomeContent,
  getPolicyPage,
  getProducts,
  getSettings,
  logAdminActivity,
  saveBannersOrder,
  saveFaqs,
  STORE_UPDATED_EVENT,
  updateBanner,
  updateHomeContent,
  updatePolicyPage,
  updateProduct,
  updateSettings,
} from '@/services';
import type {
  AnnouncementItem,
  CollectionTile,
  FaqItem,
  HeroBanner,
  HomeContent,
  PolicyPage,
  Product,
  StoreSettings,
} from '@/types/store';
import { compressUploadedImage } from '@/utils/imageUpload';
import { usePageMeta } from '@/utils/usePageMeta';

type ContentTab = 'banners' | 'tiles-ann' | 'home-sections' | 'brand-footer' | 'policies-faq';

const POLICY_SLUGS: Array<{ slug: string; label: string }> = [
  { slug: 'privacy', label: 'Privacy Policy' },
  { slug: 'terms', label: 'Terms & Conditions' },
  { slug: 'shipping', label: 'Shipping Policy' },
  { slug: 'return-refund', label: 'Return & Refund Policy' },
  { slug: 'exchange', label: 'Exchange Policy' },
  { slug: 'cancellation', label: 'Cancellation Policy' },
];

export const AdminContentPage: React.FC = () => {
  usePageMeta('Admin — Website Content', 'Manage banners, announcements, homepage sections, policies, and FAQ.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'content');

  const [tab, setTab] = useState<ContentTab>('banners');
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [homeContent, setHomeContent] = useState<HomeContent | null>(null);
  const [settingsState, setSettingsState] = useState<StoreSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [aboutPage, setAboutPage] = useState<PolicyPage | null>(null);
  const [selectedPolicySlug, setSelectedPolicySlug] = useState('privacy');
  const [policyDraft, setPolicyDraft] = useState<PolicyPage | null>(null);

  // Banner editor state
  const [bannerFormOpen, setBannerFormOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<HeroBanner | null>(null);
  const [bEyebrow, setBEyebrow] = useState('');
  const [bHeading, setBHeading] = useState('');
  const [bOffer, setBOffer] = useState('');
  const [bCtaText, setBCtaText] = useState('');
  const [bCtaLink, setBCtaLink] = useState('/shop');
  const [bImage, setBImage] = useState('/placeholders/banners/hero-1.svg');
  const [bEnabled, setBEnabled] = useState(true);

  const [deleteBannerTarget, setDeleteBannerTarget] = useState<HeroBanner | null>(null);
  const [deleteFaqTarget, setDeleteFaqTarget] = useState<FaqItem | null>(null);

  const loadAll = useCallback(async () => {
    const [bnrs, hc, st, prods, loadedFaqs, loadedAbout, loadedPol] = await Promise.all([
      getBanners(true),
      getHomeContent(),
      getSettings(),
      getProducts({ includeDisabled: true }),
      getFaqs(),
      getPolicyPage('about'),
      getPolicyPage(selectedPolicySlug),
    ]);
    setBanners(bnrs);
    setHomeContent(hc);
    setSettingsState(st);
    setProducts(prods);
    setFaqs(loadedFaqs);
    setAboutPage(loadedAbout);
    setPolicyDraft(loadedPol);
  }, [selectedPolicySlug]);

  useEffect(() => {
    void loadAll();
    const onUpdate = () => void loadAll();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadAll]);

  // ── 1. HERO BANNERS ────────────────────────────────────────────────────────
  const openNewBanner = () => {
    setEditingBanner(null);
    setBEyebrow('NEW COLLECTION');
    setBHeading('');
    setBOffer('');
    setBCtaText('Shop Now');
    setBCtaLink('/shop');
    setBImage('/placeholders/banners/hero-1.svg');
    setBEnabled(true);
    setBannerFormOpen(true);
  };

  const openEditBanner = (b: HeroBanner) => {
    setEditingBanner(b);
    setBEyebrow(b.eyebrow);
    setBHeading(b.heading);
    setBOffer(b.offerText);
    setBCtaText(b.ctaText);
    setBCtaLink(b.ctaLink);
    setBImage(b.image);
    setBEnabled(b.enabled);
    setBannerFormOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !bHeading.trim()) return;
    const payload = {
      eyebrow: bEyebrow.trim() || 'FEATURED',
      heading: bHeading.trim(),
      offerText: bOffer.trim(),
      ctaText: bCtaText.trim() || 'Shop Now',
      ctaLink: bCtaLink.trim() || '/shop',
      image: bImage,
      displayOrder: editingBanner?.displayOrder ?? banners.length + 1,
      enabled: bEnabled,
    };
    if (editingBanner) {
      await updateBanner(editingBanner.id, payload);
      await logAdminActivity({
        module: 'content',
        action: 'Updated Hero Banner',
        itemChanged: payload.heading,
      });
      showToast(`Updated hero banner "${payload.heading}"`, 'success');
    } else {
      await createBanner(payload);
      await logAdminActivity({
        module: 'content',
        action: 'Created Hero Banner',
        itemChanged: payload.heading,
      });
      showToast(`Added hero banner "${payload.heading}"`, 'success');
    }
    setBannerFormOpen(false);
  };

  const handleMoveBanner = async (idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = idx + dir;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    await saveBannersOrder(next);
    await logAdminActivity({
      module: 'content',
      action: 'Reordered Hero Banners',
      itemChanged: moved.heading,
    });
    showToast('Banner order updated', 'info');
  };

  const handleConfirmDeleteBanner = async () => {
    if (!canEdit || !deleteBannerTarget) return;
    await deleteBanner(deleteBannerTarget.id);
    await logAdminActivity({
      module: 'content',
      action: 'Deleted Hero Banner',
      itemChanged: deleteBannerTarget.heading,
    });
    showToast(`Deleted banner "${deleteBannerTarget.heading}"`, 'info');
    setDeleteBannerTarget(null);
  };

  // ── 2. TILES & ANNOUNCEMENTS ───────────────────────────────────────────────
  const handleTileChange = (id: string, patch: Partial<CollectionTile>) => {
    if (!homeContent) return;
    setHomeContent({
      ...homeContent,
      collectionTiles: homeContent.collectionTiles.map((t) =>
        t.id === id ? { ...t, ...patch } : t
      ),
    });
  };

  const handleSaveTiles = async () => {
    if (!canEdit || !homeContent) return;
    await updateHomeContent({ collectionTiles: homeContent.collectionTiles });
    await logAdminActivity({
      module: 'content',
      action: 'Updated Collection Tiles',
      itemChanged: `${homeContent.collectionTiles.length} homepage tiles`,
    });
    showToast('Collection tiles saved to storefront', 'success');
  };

  const handleAnnouncementChange = (idx: number, patch: Partial<AnnouncementItem>) => {
    if (!settingsState) return;
    const next = settingsState.announcements.map((a, i) =>
      i === idx ? { ...a, ...patch } : a
    );
    setSettingsState({ ...settingsState, announcements: next });
  };

  const handleMoveAnnouncement = (idx: number, dir: -1 | 1) => {
    if (!settingsState) return;
    const target = idx + dir;
    if (target < 0 || target >= settingsState.announcements.length) return;
    const next = [...settingsState.announcements];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setSettingsState({ ...settingsState, announcements: next });
  };

  const handleSaveAnnouncements = async () => {
    if (!canEdit || !settingsState) return;
    const clean = settingsState.announcements.filter((a) => a.text.trim());
    await updateSettings({ announcements: clean });
    await logAdminActivity({
      module: 'content',
      action: 'Updated Announcement Bar',
      itemChanged: `${clean.length} messages`,
    });
    showToast('Announcement bar updated on storefront', 'success');
  };

  // ── 3. HOME SECTIONS & PRODUCT FLAGS ───────────────────────────────────────
  const handleSaveHomeSections = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !homeContent) return;
    await updateHomeContent({
      brandIntroHeading: homeContent.brandIntroHeading,
      brandIntroText: homeContent.brandIntroText,
      newArrivalsHeading: homeContent.newArrivalsHeading,
      newArrivalsSubheading: homeContent.newArrivalsSubheading,
      bestSellersHeading: homeContent.bestSellersHeading,
      bestSellersSubheading: homeContent.bestSellersSubheading,
      twinningHeading: homeContent.twinningHeading,
      twinningSubheading: homeContent.twinningSubheading,
      lifestyleStripHeading: homeContent.lifestyleStripHeading,
      lifestyleStripSubtext: homeContent.lifestyleStripSubtext,
      lifestyleStripImage: homeContent.lifestyleStripImage,
    });
    await logAdminActivity({
      module: 'content',
      action: 'Updated Homepage Sections',
      itemChanged: 'Headings & lifestyle strip',
    });
    showToast('Homepage headings & story saved', 'success');
  };

  const handleToggleProductFlag = async (
    product: Product,
    field: 'isFeatured' | 'isNewArrival' | 'isBestSeller'
  ) => {
    if (!canEdit) return;
    const nextVal = !product[field];
    await updateProduct(product.id, { [field]: nextVal });
    await logAdminActivity({
      module: 'content',
      action: `Updated ${field} Flag`,
      itemChanged: `${product.name} → ${nextVal}`,
    });
    showToast(`${product.name} updated`, 'info');
  };

  // ── 4. BRAND, ABOUT, CONTACT, SOCIAL & FOOTER ──────────────────────────────
  const handleSaveBrandAndAbout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !settingsState) return;
    await updateSettings({
      brandName: settingsState.brandName,
      logoText: settingsState.logoText,
      tagline: settingsState.tagline,
      description: settingsState.description,
      contactPhone: settingsState.contactPhone,
      whatsappNumber: settingsState.whatsappNumber,
      contactEmail: settingsState.contactEmail,
      address: settingsState.address,
      socialLinks: settingsState.socialLinks,
      footerNote: settingsState.footerNote,
    });
    if (aboutPage) {
      await updatePolicyPage('about', {
        title: aboutPage.title,
        sections: aboutPage.sections,
      });
    }
    await logAdminActivity({
      module: 'content',
      action: 'Updated Brand, Contact & About',
      itemChanged: settingsState.brandName,
    });
    showToast('Brand, About Us & footer updated on storefront', 'success');
  };

  // ── 5. POLICIES & FAQ ──────────────────────────────────────────────────────
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !policyDraft) return;
    await updatePolicyPage(policyDraft.slug, {
      title: policyDraft.title,
      sections: policyDraft.sections,
    });
    await logAdminActivity({
      module: 'content',
      action: 'Updated Policy Page',
      itemChanged: policyDraft.title,
    });
    showToast(`Saved ${policyDraft.title}`, 'success');
  };

  const handleMoveFaq = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= faqs.length) return;
    const next = [...faqs];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setFaqs(next);
  };

  const handleSaveFaqsList = async () => {
    if (!canEdit) return;
    const clean = faqs.filter((f) => f.question.trim() && f.answer.trim());
    await saveFaqs(clean);
    await logAdminActivity({
      module: 'content',
      action: 'Updated FAQs',
      itemChanged: `${clean.length} FAQ items`,
    });
    showToast('FAQs saved to storefront', 'success');
  };

  const handleConfirmDeleteFaq = async () => {
    if (!canEdit || !deleteFaqTarget) return;
    const next = faqs.filter((f) => f.id !== deleteFaqTarget.id);
    setFaqs(next);
    await saveFaqs(next);
    await logAdminActivity({
      module: 'content',
      action: 'Deleted FAQ',
      itemChanged: deleteFaqTarget.question,
    });
    showToast('FAQ deleted', 'info');
    setDeleteFaqTarget(null);
  };

  const handleUploadImage = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!canEdit || !file) return;
    try {
      const compressed = await compressUploadedImage(file, 1000, 0.8);
      onDone(compressed);
      showToast('Image uploaded & compressed', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Website Content
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Every banner, announcement, section heading, policy, and FAQ change updates the
            storefront immediately.
          </p>
        </div>

        {!canEdit && (
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)] self-start sm:self-auto">
            View-Only Access
          </span>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-2">
        {(
          [
            { id: 'banners', label: 'Hero Banners' },
            { id: 'tiles-ann', label: 'Tiles & Announcements' },
            { id: 'home-sections', label: 'Home & Featured' },
            { id: 'brand-footer', label: 'About, Contact & Footer' },
            { id: 'policies-faq', label: 'Policies & FAQ' },
          ] as Array<{ id: ContentTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === t.id
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'text-[var(--color-deep)] hover:bg-[var(--color-bg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HERO BANNERS */}
      {tab === 'banners' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            {canEdit && (
              <button
                type="button"
                onClick={openNewBanner}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Hero Banner</span>
              </button>
            )}
          </div>

          {bannerFormOpen && (
            <form
              onSubmit={(e) => void handleSaveBanner(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold">
                  {editingBanner ? 'Edit Hero Banner' : 'New Hero Banner'}
                </h2>
                <button
                  type="button"
                  onClick={() => setBannerFormOpen(false)}
                  aria-label="Close banner editor"
                  className="p-1 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Eyebrow Label</label>
                  <input
                    type="text"
                    value={bEyebrow}
                    onChange={(e) => setBEyebrow(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Heading *</label>
                  <input
                    type="text"
                    required
                    value={bHeading}
                    onChange={(e) => setBHeading(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Offer / Subtext</label>
                  <input
                    type="text"
                    value={bOffer}
                    onChange={(e) => setBOffer(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Button Text</label>
                    <input
                      type="text"
                      value={bCtaText}
                      onChange={(e) => setBCtaText(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Button Link</label>
                    <input
                      type="text"
                      value={bCtaLink}
                      onChange={(e) => setBCtaLink(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <img
                  src={bImage}
                  alt="Banner preview"
                  className="w-44 h-20 object-cover rounded-xl border border-[var(--color-border)]"
                />
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Banner Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      void handleUploadImage(e.target.files?.[0], setBImage);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bEnabled}
                    onChange={(e) => setBEnabled(e.target.checked)}
                    className="accent-[var(--color-primary)]"
                  />
                  <span>Enabled</span>
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBannerFormOpen(false)}
                  className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                >
                  Save Banner
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {banners.map((b, idx) => (
              <div
                key={b.id}
                className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={b.image}
                    alt={b.heading}
                    className="w-28 h-16 rounded-xl object-cover border border-[var(--color-border)] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
                      #{idx + 1} · {b.eyebrow}
                    </p>
                    <p className="text-sm font-bold text-[var(--color-deep)] truncate">
                      {b.heading}
                    </p>
                    <p className="text-xs text-[var(--color-deep-muted)] truncate">
                      {b.offerText} · CTA: {b.ctaText} ({b.ctaLink})
                    </p>
                  </div>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveBanner(idx, -1)}
                      aria-label="Move banner up"
                      className="p-1.5 rounded-full border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === banners.length - 1}
                      onClick={() => void handleMoveBanner(idx, 1)}
                      aria-label="Move banner down"
                      className="p-1.5 rounded-full border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void updateBanner(b.id, { enabled: !b.enabled }).then(async () => {
                          await logAdminActivity({
                            module: 'content',
                            action: !b.enabled ? 'Enabled Banner' : 'Disabled Banner',
                            itemChanged: b.heading,
                          });
                          showToast(`Banner ${!b.enabled ? 'enabled' : 'disabled'}`, 'info');
                        });
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        b.enabled
                          ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      }`}
                    >
                      {b.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditBanner(b)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteBannerTarget(b)}
                      aria-label={`Delete ${b.heading}`}
                      className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: COLLECTION TILES & ANNOUNCEMENT BAR */}
      {tab === 'tiles-ann' && homeContent && settingsState && (
        <div className="space-y-6">
          {/* Announcement Bar */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold">Announcement Bar Messages</h2>
              {canEdit && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsState({
                        ...settingsState,
                        announcements: [
                          ...settingsState.announcements,
                          { id: `ann-${Date.now()}`, text: '', link: '/shop' },
                        ],
                      })
                    }
                    className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                  >
                    + Add Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveAnnouncements()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Announcements</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {settingsState.announcements.map((ann, idx) => (
                <div
                  key={ann.id}
                  className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
                >
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={ann.text}
                    onChange={(e) => handleAnnouncementChange(idx, { text: e.target.value })}
                    placeholder="Announcement text…"
                    className="flex-[2] px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={ann.link ?? ''}
                    onChange={(e) => handleAnnouncementChange(idx, { link: e.target.value })}
                    placeholder="Link (e.g. /shop)"
                    className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                  />
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveAnnouncement(idx, -1)}
                        className="p-2 rounded-lg border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === settingsState.announcements.length - 1}
                        onClick={() => handleMoveAnnouncement(idx, 1)}
                        className="p-2 rounded-lg border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsState({
                            ...settingsState,
                            announcements: settingsState.announcements.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-2 rounded-lg border border-[var(--color-border)] text-[var(--color-accent)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Collection Tiles */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold">Homepage Collection Tiles</h2>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void handleSaveTiles()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Tiles</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {homeContent.collectionTiles.map((tile) => (
                <div
                  key={tile.id}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={tile.image}
                      alt={tile.title}
                      className="w-20 h-16 rounded-lg object-cover border border-[var(--color-border)] shrink-0"
                    />
                    {canEdit && (
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Tile Image</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleUploadImage(e.target.files?.[0], (url) =>
                              handleTileChange(tile.id, { image: url })
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={tile.title}
                      onChange={(e) => handleTileChange(tile.id, { title: e.target.value })}
                      placeholder="Tile heading"
                      className="px-3 py-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] font-semibold"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={tile.ctaText}
                      onChange={(e) => handleTileChange(tile.id, { ctaText: e.target.value })}
                      placeholder="Button label"
                      className="px-3 py-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={tile.subtitle}
                      onChange={(e) => handleTileChange(tile.id, { subtitle: e.target.value })}
                      placeholder="Subtitle"
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={tile.ctaLink}
                      onChange={(e) => handleTileChange(tile.id, { ctaLink: e.target.value })}
                      placeholder="Link (/collections/...)"
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: HOME SECTIONS & FEATURED PRODUCTS */}
      {tab === 'home-sections' && homeContent && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleSaveHomeSections(e)}
            className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Homepage Section Headings</h2>
              {canEdit && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Headings</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Brand Intro Heading</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={homeContent.brandIntroHeading}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, brandIntroHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Brand Intro Story</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={homeContent.brandIntroText}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, brandIntroText: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">New Arrivals Heading</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={homeContent.newArrivalsHeading ?? 'New Arrivals'}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, newArrivalsHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Best Sellers Heading</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={homeContent.bestSellersHeading ?? 'Best Sellers'}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, bestSellersHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Twinning Section Heading</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={homeContent.twinningHeading ?? 'Mom & Me Twinning'}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, twinningHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Lifestyle Strip Heading</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={homeContent.lifestyleStripHeading}
                  onChange={(e) =>
                    setHomeContent({ ...homeContent, lifestyleStripHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
            </div>
          </form>

          {/* Select Featured / New Arrival / Best Seller Products */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <h2 className="font-display text-2xl font-semibold">
              Curate Featured, New Arrivals &amp; Best Sellers
            </h2>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2.5 px-3 font-semibold">Product</th>
                    <th className="py-2.5 px-3 text-center font-semibold">Featured</th>
                    <th className="py-2.5 px-3 text-center font-semibold">New Arrival</th>
                    <th className="py-2.5 px-3 text-center font-semibold">Best Seller</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-3 font-medium">{p.name}</td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={p.isFeatured}
                          onChange={() => void handleToggleProductFlag(p, 'isFeatured')}
                          className="w-4 h-4 accent-[var(--color-primary)]"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={p.isNewArrival}
                          onChange={() => void handleToggleProductFlag(p, 'isNewArrival')}
                          className="w-4 h-4 accent-[var(--color-primary)]"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={p.isBestSeller}
                          onChange={() => void handleToggleProductFlag(p, 'isBestSeller')}
                          className="w-4 h-4 accent-[var(--color-primary)]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: BRAND, ABOUT US, CONTACT, SOCIAL & FOOTER */}
      {tab === 'brand-footer' && settingsState && (
        <form
          onSubmit={(e) => void handleSaveBrandAndAbout(e)}
          className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold">
              About Us, Contact, Social &amp; Footer
            </h2>
            {canEdit && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Details</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1">Brand Name</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.brandName}
                onChange={(e) =>
                  setSettingsState({
                    ...settingsState,
                    brandName: e.target.value,
                    logoText: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Brand Tagline</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.tagline}
                onChange={(e) =>
                  setSettingsState({ ...settingsState, tagline: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Contact Phone</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.contactPhone}
                onChange={(e) =>
                  setSettingsState({ ...settingsState, contactPhone: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Support Email</label>
              <input
                type="email"
                disabled={!canEdit}
                value={settingsState.contactEmail}
                onChange={(e) =>
                  setSettingsState({ ...settingsState, contactEmail: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Studio Address</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.address}
                onChange={(e) =>
                  setSettingsState({ ...settingsState, address: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Instagram URL</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.socialLinks.instagram}
                onChange={(e) =>
                  setSettingsState({
                    ...settingsState,
                    socialLinks: { ...settingsState.socialLinks, instagram: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Facebook URL</label>
              <input
                type="text"
                disabled={!canEdit}
                value={settingsState.socialLinks.facebook}
                onChange={(e) =>
                  setSettingsState({
                    ...settingsState,
                    socialLinks: { ...settingsState.socialLinks, facebook: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Footer Bottom Note</label>
              <input
                type="text"
                disabled={!canEdit}
                value={
                  settingsState.footerNote ??
                  'Phase 2 Interactive Storefront & Admin Demo — No real payments or orders processed.'
                }
                onChange={(e) =>
                  setSettingsState({ ...settingsState, footerNote: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
          </div>

          {aboutPage && (
            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
              <h3 className="font-display text-xl font-semibold">About Us Page Content</h3>
              {aboutPage.sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-3.5 space-y-2"
                >
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={sec.heading}
                    onChange={(e) =>
                      setAboutPage({
                        ...aboutPage,
                        sections: aboutPage.sections.map((s, i) =>
                          i === idx ? { ...s, heading: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={sec.body}
                    onChange={(e) =>
                      setAboutPage({
                        ...aboutPage,
                        sections: aboutPage.sections.map((s, i) =>
                          i === idx ? { ...s, body: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm"
                  />
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      {/* TAB 5: POLICIES & FAQ */}
      {tab === 'policies-faq' && (
        <div className="space-y-6">
          {/* Policy Pages Editor */}
          {policyDraft && (
            <form
              onSubmit={(e) => void handleSavePolicy(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl font-semibold">Policy Editor</h2>
                  <select
                    value={selectedPolicySlug}
                    onChange={(e) => setSelectedPolicySlug(e.target.value)}
                    aria-label="Select policy page"
                    className="px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold"
                  >
                    {POLICY_SLUGS.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                {canEdit && (
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Policy</span>
                  </button>
                )}
              </div>

              {policyDraft.sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-3.5 space-y-2"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={sec.heading}
                      onChange={(e) =>
                        setPolicyDraft({
                          ...policyDraft,
                          sections: policyDraft.sections.map((s, i) =>
                            i === idx ? { ...s, heading: e.target.value } : s
                          ),
                        })
                      }
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-bold"
                    />
                    {canEdit && policyDraft.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPolicyDraft({
                            ...policyDraft,
                            sections: policyDraft.sections.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1.5 text-[var(--color-accent)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={sec.body}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        sections: policyDraft.sections.map((s, i) =>
                          i === idx ? { ...s, body: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm"
                  />
                </div>
              ))}

              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setPolicyDraft({
                      ...policyDraft,
                      sections: [
                        ...policyDraft.sections,
                        { heading: 'New Section', body: 'Enter policy details…' },
                      ],
                    })
                  }
                  className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                >
                  + Add Policy Section
                </button>
              )}
            </form>
          )}

          {/* FAQ Editor */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold">FAQ Editor</h2>
              {canEdit && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFaqs((prev) => [
                        ...prev,
                        {
                          id: `faq-${Date.now()}`,
                          category: 'General',
                          question: 'New FAQ Question',
                          answer: 'Enter answer…',
                          displayOrder: prev.length + 1,
                        },
                      ])
                    }
                    className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                  >
                    + Add FAQ
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveFaqsList()}
                    className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save FAQs</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {faqs.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={item.category}
                      onChange={(e) =>
                        setFaqs((prev) =>
                          prev.map((f, i) =>
                            i === idx ? { ...f, category: e.target.value } : f
                          )
                        )
                      }
                      placeholder="Category"
                      className="px-3 py-1 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold"
                    />
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveFaq(idx, -1)}
                          className="p-1.5 rounded-lg border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === faqs.length - 1}
                          onClick={() => handleMoveFaq(idx, 1)}
                          className="p-1.5 rounded-lg border border-[var(--color-border)] disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteFaqTarget(item)}
                          className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-accent)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={item.question}
                    onChange={(e) =>
                      setFaqs((prev) =>
                        prev.map((f, i) =>
                          i === idx ? { ...f, question: e.target.value } : f
                        )
                      )
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm font-semibold"
                  />
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={item.answer}
                    onChange={(e) =>
                      setFaqs((prev) =>
                        prev.map((f, i) =>
                          i === idx ? { ...f, answer: e.target.value } : f
                        )
                      )
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteBannerTarget)}
        title="Delete Hero Banner"
        message={`Remove hero banner "${deleteBannerTarget?.heading ?? ''}" from the homepage slider?`}
        confirmLabel="Delete Banner"
        onConfirm={() => void handleConfirmDeleteBanner()}
        onCancel={() => setDeleteBannerTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteFaqTarget)}
        title="Delete FAQ"
        message={`Delete "${deleteFaqTarget?.question ?? ''}"?`}
        confirmLabel="Delete FAQ"
        onConfirm={() => void handleConfirmDeleteFaq()}
        onCancel={() => setDeleteFaqTarget(null)}
      />
    </div>
  );
};
