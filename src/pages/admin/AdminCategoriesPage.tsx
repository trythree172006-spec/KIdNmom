import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Layers,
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
  createCategory,
  createSection,
  deleteCategory,
  deleteSection,
  getCategories,
  getProducts,
  getSections,
  logAdminActivity,
  reorderSections,
  STORE_UPDATED_EVENT,
  updateCategory,
  updateSection,
  uploadCatalogImage,
} from '@/services';
import type { Category, Product, Section } from '@/types/store';
import { slugifyText } from '@/utils/csvExport';
import { usePageMeta } from '@/utils/usePageMeta';

const DEFAULT_SECTION_SLUGS = new Set([
  'newborn-baby-clothes',
  'kids-clothing',
  'maternity-wear',
  'ladies-clothing',
]);

type PageTab = 'collections' | 'sections';

interface AdminCategoriesPageProps {
  initialTab?: PageTab;
}

export const AdminCategoriesPage: React.FC<AdminCategoriesPageProps> = ({
  initialTab = 'collections',
}) => {
  usePageMeta('Admin — Sections & Collections', 'Manage sections, collections, banners, and order.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'categories');

  const [tab, setTab] = useState<PageTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>('all');

  // Collection (Category) form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [sectionId, setSectionId] = useState<string>('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManual, setSlugManual] = useState(false);
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [enabled, setEnabled] = useState(true);
  const [subcategories, setSubcategories] = useState<string[]>([]);
  const [newSub, setNewSub] = useState('');
  const [tileImage, setTileImage] = useState('/placeholders/tiles/tile-maternity.svg');
  const [bannerImage, setBannerImage] = useState('/placeholders/banners/cat-maternity.svg');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  // Section form state
  const [secFormOpen, setSecFormOpen] = useState(false);
  const [editingSec, setEditingSec] = useState<Section | null>(null);
  const [secName, setSecName] = useState('');
  const [secSlug, setSecSlug] = useState('');
  const [secSlugManual, setSecSlugManual] = useState(false);
  const [secDescription, setSecDescription] = useState('');
  const [secOrder, setSecOrder] = useState('1');
  const [secEnabled, setSecEnabled] = useState(true);
  const [secImage, setSecImage] = useState('/placeholders/tiles/tile-baby.svg');
  const [secBanner, setSecBanner] = useState('/placeholders/banners/cat-baby.svg');
  const [secError, setSecError] = useState<string | null>(null);
  const [deleteSecTarget, setDeleteSecTarget] = useState<Section | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const errors: string[] = [];
    try {
      const [secsRes, catsRes, prodsRes] = await Promise.allSettled([
        getSections(true),
        getCategories(true),
        getProducts({ includeDisabled: true }),
      ]);

      if (secsRes.status === 'fulfilled') {
        setSections(secsRes.value);
      } else {
        setSections([]);
        errors.push(
          `Sections: ${secsRes.reason instanceof Error ? secsRes.reason.message : 'Failed to load sections.'}`
        );
      }

      if (catsRes.status === 'fulfilled') {
        setCategories(catsRes.value);
      } else {
        setCategories([]);
        errors.push(
          `Collections: ${catsRes.reason instanceof Error ? catsRes.reason.message : 'Failed to load collections.'}`
        );
      }

      if (prodsRes.status === 'fulfilled') {
        setProducts(prodsRes.value);
      } else {
        setProducts([]);
        errors.push(
          `Products: ${prodsRes.reason instanceof Error ? prodsRes.reason.message : 'Failed to load products.'}`
        );
      }

      if (errors.length > 0) {
        setLoadError(errors.join(' | '));
      }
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

  const filteredCategories = useMemo(() => {
    if (sectionFilter === 'all') return categories;
    if (sectionFilter === 'unassigned') return categories.filter((c) => !c.sectionId);
    return categories.filter((c) => c.sectionId === sectionFilter);
  }, [categories, sectionFilter]);

  // ---------- Collection Handlers ----------
  const openCreateForm = () => {
    setEditingCat(null);
    const defaultSecId = sectionFilter !== 'all' && sectionFilter !== 'unassigned'
      ? sectionFilter
      : sections[0]?.id ?? '';
    setSectionId(defaultSecId);
    setName('');
    setSlug('');
    setSlugManual(false);
    setTagline('');
    setDescription('');
    const colsInSection = categories.filter((c) => c.sectionId === defaultSecId);
    setDisplayOrder(String(colsInSection.length + 1));
    setEnabled(true);
    setSubcategories([]);
    setNewSub('');
    setTileImage('/placeholders/tiles/tile-maternity.svg');
    setBannerImage('/placeholders/banners/cat-maternity.svg');
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (cat: Category) => {
    setEditingCat(cat);
    setSectionId(cat.sectionId ?? '');
    setName(cat.name);
    setSlug(cat.slug);
    setSlugManual(true);
    setTagline(cat.tagline);
    setDescription(cat.description);
    setDisplayOrder(String(cat.displayOrder));
    setEnabled(cat.enabled);
    setSubcategories(cat.subcategories);
    setNewSub('');
    setTileImage(cat.tileImage);
    setBannerImage(cat.bannerImage);
    setError(null);
    setFormOpen(true);
  };

  const handleImageUpload = async (target: 'tile' | 'banner', file: File | undefined) => {
    if (!canEdit || !file) return;
    try {
      const uploadedUrl = await uploadCatalogImage(file, 'categories');
      if (target === 'tile') setTileImage(uploadedUrl);
      else setBannerImage(uploadedUrl);
      showToast(`${target === 'tile' ? 'Collection image' : 'Banner image'} uploaded`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleAddSubcategory = () => {
    const clean = newSub.trim();
    if (!clean) return;
    if (subcategories.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    setSubcategories((prev) => [...prev, clean]);
    setNewSub('');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);

    const cleanName = name.trim();
    const cleanSlug = slugifyText(slug);
    const orderNum = Math.max(1, Math.floor(Number(displayOrder) || 1));

    if (!cleanName || !cleanSlug) {
      setError('Collection name and slug are required.');
      return;
    }

    try {
      const payload = {
        sectionId: sectionId || null,
        name: cleanName,
        slug: cleanSlug,
        tagline: tagline.trim() || `${cleanName} collection`,
        description: description.trim() || cleanName,
        displayOrder: orderNum,
        subcategories,
        tileImage,
        bannerImage,
        enabled,
      };

      if (editingCat) {
        await updateCategory(editingCat.id, payload);
        await logAdminActivity({
          module: 'categories',
          action: 'Updated Category',
          itemChanged: `${cleanName} (${cleanSlug})`,
        });
        showToast(`Updated collection "${cleanName}"`, 'success');
      } else {
        await createCategory(payload);
        await logAdminActivity({
          module: 'categories',
          action: 'Created Category',
          itemChanged: `${cleanName} (${cleanSlug})`,
        });
        showToast(`Created collection "${cleanName}"`, 'success');
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save collection.';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleToggleEnabled = async (cat: Category) => {
    if (!canEdit) return;
    const nextEnabled = !cat.enabled;
    try {
      await updateCategory(cat.id, { enabled: nextEnabled });
      await logAdminActivity({
        module: 'categories',
        action: nextEnabled ? 'Enabled Category' : 'Disabled Category',
        itemChanged: cat.name,
      });
      showToast(`${cat.name} ${nextEnabled ? 'enabled' : 'disabled'}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update collection.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    try {
      await deleteCategory(deleteTarget.id);
      await logAdminActivity({
        module: 'categories',
        action: 'Deleted Category',
        itemChanged: `${deleteTarget.name} (${deleteTarget.slug})`,
      });
      showToast(`Deleted collection "${deleteTarget.name}"`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete collection.', 'error');
      setDeleteTarget(null);
    }
  };

  // ---------- Section Handlers ----------
  const openCreateSectionForm = () => {
    setEditingSec(null);
    setSecName('');
    setSecSlug('');
    setSecSlugManual(false);
    setSecDescription('');
    setSecOrder(String(sections.length + 1));
    setSecEnabled(true);
    setSecImage('/placeholders/tiles/tile-baby.svg');
    setSecBanner('/placeholders/banners/cat-baby.svg');
    setSecError(null);
    setSecFormOpen(true);
  };

  const openEditSectionForm = (sec: Section) => {
    setEditingSec(sec);
    setSecName(sec.name);
    setSecSlug(sec.slug);
    setSecSlugManual(true);
    setSecDescription(sec.description);
    setSecOrder(String(sec.displayOrder));
    setSecEnabled(sec.enabled);
    setSecImage(sec.image || '/placeholders/tiles/tile-baby.svg');
    setSecBanner(sec.banner || '/placeholders/banners/cat-baby.svg');
    setSecError(null);
    setSecFormOpen(true);
  };

  const handleSectionImageUpload = async (target: 'image' | 'banner', file: File | undefined) => {
    if (!canEdit || !file) return;
    try {
      const uploadedUrl = await uploadCatalogImage(file, 'sections');
      if (target === 'image') setSecImage(uploadedUrl);
      else setSecBanner(uploadedUrl);
      showToast(`Section ${target} uploaded`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Section image upload failed.';
      setSecError(msg);
      showToast(msg, 'error');
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSecError(null);

    const cleanName = secName.trim();
    const cleanSlug = slugifyText(secSlug);
    const orderNum = Math.max(1, Math.floor(Number(secOrder) || 1));

    if (!cleanName || !cleanSlug) {
      setSecError('Section name and slug are required.');
      return;
    }

    try {
      const payload = {
        name: cleanName,
        slug: cleanSlug,
        description: secDescription.trim(),
        displayOrder: orderNum,
        image: secImage,
        banner: secBanner,
        enabled: secEnabled,
      };
      if (editingSec) {
        await updateSection(editingSec.id, payload);
        showToast(`Updated section "${cleanName}"`, 'success');
      } else {
        await createSection(payload);
        showToast(`Created section "${cleanName}"`, 'success');
      }
      setSecFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save section.';
      setSecError(msg);
      showToast(msg, 'error');
    }
  };

  const handleToggleSectionEnabled = async (sec: Section) => {
    if (!canEdit) return;
    try {
      await updateSection(sec.id, { enabled: !sec.enabled });
      showToast(`${sec.name} ${!sec.enabled ? 'enabled' : 'disabled'}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update section.', 'error');
    }
  };

  const handleMoveSection = async (idx: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= sections.length) return;
    const next = [...sections];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setSections(next.map((s, i) => ({ ...s, displayOrder: i + 1 })));
    try {
      await reorderSections(next.map((s) => s.id));
      showToast('Sections reordered', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reorder sections.', 'error');
      void loadData();
    }
  };

  const handleConfirmDeleteSection = async () => {
    if (!canEdit || !deleteSecTarget) return;
    try {
      await deleteSection(deleteSecTarget.id);
      showToast(`Deleted section "${deleteSecTarget.name}"`, 'info');
      setDeleteSecTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete section.', 'error');
      setDeleteSecTarget(null);
    }
  };

  const productCountFor = (catId: string) =>
    products.filter((p) => p.categoryId === catId).length;

  const collectionCountForSection = (secId: string) =>
    categories.filter((c) => c.sectionId === secId).length;

  const productCountForSection = (secId: string) => {
    const colIds = new Set(
      categories.filter((c) => c.sectionId === secId).map((c) => c.id)
    );
    return products.filter((p) => p.sectionId === secId || colIds.has(p.categoryId)).length;
  };

  const handleRequestDeleteSection = (sec: Section) => {
    const colCount = collectionCountForSection(sec.id);
    const prodCount = productCountForSection(sec.id);
    if (colCount > 0 || prodCount > 0) {
      const parts: string[] = [];
      if (colCount > 0) parts.push(`${colCount} collection${colCount === 1 ? '' : 's'}`);
      if (prodCount > 0) parts.push(`${prodCount} product${prodCount === 1 ? '' : 's'}`);
      const msg = `Cannot delete "${sec.name}" because it still has ${parts.join(' and ')}. Move or delete them first (or disable the section instead).`;
      setSecError(msg);
      showToast(msg, 'error');
      return;
    }
    setDeleteSecTarget(sec);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Sections &amp; Collections
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Organise your catalog as Sections &gt; Collections &gt; Products. Collections can be
            moved between sections at any time.
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={tab === 'sections' ? openCreateSectionForm : openCreateForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{tab === 'sections' ? 'Add Section' : 'Add Collection'}</span>
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
            View-Only Access
          </span>
        )}
      </div>

      {/* Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] hover:opacity-90 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-[var(--color-card)] border border-[var(--color-border)] p-1">
          <button
            type="button"
            onClick={() => setTab('collections')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              tab === 'collections'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'text-[var(--color-deep)] hover:bg-[var(--color-bg)]'
            }`}
          >
            Collections ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('sections')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              tab === 'sections'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'text-[var(--color-deep)] hover:bg-[var(--color-bg)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Sections ({sections.length})</span>
          </button>
        </div>

        {tab === 'collections' && (
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label="Filter collections by section"
            className="px-3 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)]"
          >
            <option value="all">All Sections</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.name}
              </option>
            ))}
            <option value="unassigned">Unassigned</option>
          </select>
        )}
      </div>

      {/* =================== COLLECTIONS TAB =================== */}
      {tab === 'collections' && (
        <>
          {formOpen && (
            <form
              onSubmit={(e) => void handleSaveCategory(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4 shadow-xs"
              noValidate
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  {editingCat ? `Edit Collection: ${editingCat.name}` : 'New Collection'}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Close collection form"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Section</label>
                  <select
                    disabled={!canEdit}
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  >
                    <option value="">Unassigned</option>
                    {sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Collection Name *</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!slugManual) setSlug(slugifyText(val));
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Slug *</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={slug}
                    onChange={(e) => {
                      setSlugManual(true);
                      setSlug(e.target.value);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Order Within Section
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Collection Tagline</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Shown on collection banner"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer w-full">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                    <span className="text-xs font-semibold">Enabled on Storefront Menu</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Description</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>

              {/* Subcategories */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold">Subcategories</label>
                <div className="flex flex-wrap gap-2">
                  {subcategories.map((sub) => (
                    <span
                      key={sub}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]"
                    >
                      <span>{sub}</span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            setSubcategories((prev) => prev.filter((item) => item !== sub))
                          }
                          aria-label={`Remove ${sub}`}
                          className="hover:text-[var(--color-accent)] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                {canEdit && (
                  <div className="flex gap-2 max-w-sm">
                    <input
                      type="text"
                      value={newSub}
                      onChange={(e) => setNewSub(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubcategory();
                        }
                      }}
                      placeholder="Add subcategory…"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleAddSubcategory}
                      className="px-4 py-1.5 rounded-full border border-[var(--color-deep)] text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              {/* Tile & Banner Images */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Collection Image</span>
                    {canEdit && (
                      <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleImageUpload('tile', e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <img
                    src={tileImage}
                    alt="Collection preview"
                    className="w-full h-32 object-cover rounded-lg border border-[var(--color-border)]"
                  />
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Collection Banner Image</span>
                    {canEdit && (
                      <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleImageUpload('banner', e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <img
                    src={bannerImage}
                    alt="Collection banner preview"
                    className="w-full h-32 object-cover rounded-lg border border-[var(--color-border)]"
                  />
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end gap-2 pt-2">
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
                    <span>{editingCat ? 'Save Collection' : 'Create Collection'}</span>
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Collections Table */}
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
            {loading ? (
              <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading collections…</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                      <th className="py-3 px-4 font-semibold">Order</th>
                      <th className="py-3 px-3 font-semibold">Collection</th>
                      <th className="py-3 px-3 font-semibold">Section</th>
                      <th className="py-3 px-3 font-semibold">Subcategories</th>
                      <th className="py-3 px-3 font-semibold">Products</th>
                      <th className="py-3 px-3 font-semibold">Status</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {filteredCategories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-[var(--color-bg)]/50">
                        <td className="py-3 px-4 font-semibold text-[var(--color-deep)]">
                          #{cat.displayOrder}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={cat.tileImage}
                              alt={cat.name}
                              className="w-12 h-10 rounded-lg object-cover border border-[var(--color-border)] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--color-deep)]">{cat.name}</p>
                              <p className="text-[11px] text-[var(--color-deep-muted)]">
                                /{cat.slug}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-[var(--color-deep)]">
                          {cat.sectionName ? (
                            <span className="px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]">
                              {cat.sectionName}
                            </span>
                          ) : (
                            <span className="text-[var(--color-deep-muted)]">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-[var(--color-deep-muted)]">
                          {cat.subcategories.length > 0 ? cat.subcategories.join(', ') : 'None'}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[var(--color-deep)]">
                          {productCountFor(cat.id)}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => void handleToggleEnabled(cat)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              canEdit ? 'cursor-pointer' : 'cursor-default'
                            } ${
                              cat.enabled
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            }`}
                          >
                            {cat.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(cat)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{canEdit ? 'Edit' : 'View'}</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(cat)}
                                aria-label={`Delete ${cat.name}`}
                                className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =================== SECTIONS TAB =================== */}
      {tab === 'sections' && (
        <>
          {secFormOpen && (
            <form
              onSubmit={(e) => void handleSaveSection(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4 shadow-xs"
              noValidate
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  {editingSec ? `Edit Section: ${editingSec.name}` : 'New Section'}
                </h2>
                <button
                  type="button"
                  onClick={() => setSecFormOpen(false)}
                  aria-label="Close section form"
                  className="p-1.5 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {secError && (
                <p className="px-3.5 py-2 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-semibold">
                  {secError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Section Name *</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={secName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSecName(val);
                      if (!secSlugManual) setSecSlug(slugifyText(val));
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Slug *</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={secSlug}
                    onChange={(e) => {
                      setSecSlugManual(true);
                      setSecSlug(e.target.value);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={secOrder}
                    onChange={(e) => setSecOrder(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Description</label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={secDescription}
                  onChange={(e) => setSecDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer max-w-xs">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={secEnabled}
                  onChange={(e) => setSecEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <span className="text-xs font-semibold">Enabled on Storefront</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Section Image</span>
                    {canEdit && (
                      <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleSectionImageUpload('image', e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <img
                    src={secImage}
                    alt="Section preview"
                    className="w-full h-32 object-cover rounded-lg border border-[var(--color-border)]"
                  />
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Section Banner</span>
                    {canEdit && (
                      <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            void handleSectionImageUpload('banner', e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <img
                    src={secBanner}
                    alt="Section banner preview"
                    className="w-full h-32 object-cover rounded-lg border border-[var(--color-border)]"
                  />
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSecFormOpen(false)}
                    className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-6 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{editingSec ? 'Save Section' : 'Create Section'}</span>
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Sections Table */}
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
            {loading ? (
              <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading sections…</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                      <th className="py-3 px-4 font-semibold">Order</th>
                      <th className="py-3 px-3 font-semibold">Section</th>
                      <th className="py-3 px-3 font-semibold">Collections / Products</th>
                      <th className="py-3 px-3 font-semibold">Status</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {sections.map((sec, idx) => (
                      <tr key={sec.id} className="hover:bg-[var(--color-bg)]/50">
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--color-deep)] w-6">
                              #{sec.displayOrder}
                            </span>
                            {canEdit && (
                              <div className="inline-flex gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => void handleMoveSection(idx, -1)}
                                  aria-label={`Move ${sec.name} up`}
                                  className="p-1 rounded border border-[var(--color-border)] disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === sections.length - 1}
                                  onClick={() => void handleMoveSection(idx, 1)}
                                  aria-label={`Move ${sec.name} down`}
                                  className="p-1 rounded border border-[var(--color-border)] disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={sec.image || '/placeholders/tiles/tile-baby.svg'}
                              alt={sec.name}
                              className="w-12 h-10 rounded-lg object-cover border border-[var(--color-border)] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-[var(--color-deep)]">{sec.name}</p>
                                {DEFAULT_SECTION_SLUGS.has(sec.slug) && (
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[10px] font-semibold text-[var(--color-deep-muted)]">
                                    Default
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--color-deep-muted)]">
                                /{sec.slug}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-[var(--color-deep)] whitespace-nowrap">
                          <span className="font-semibold">{collectionCountForSection(sec.id)}</span>{' '}
                          col ·{' '}
                          <span className="font-semibold">{productCountForSection(sec.id)}</span>{' '}
                          prod
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => void handleToggleSectionEnabled(sec)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              canEdit ? 'cursor-pointer' : 'cursor-default'
                            } ${
                              sec.enabled
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            }`}
                          >
                            {sec.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditSectionForm(sec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{canEdit ? 'Edit' : 'View'}</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleRequestDeleteSection(sec)}
                                aria-label={`Delete ${sec.name}`}
                                className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Collection"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? ${
                productCountFor(deleteTarget.id) > 0
                  ? `${productCountFor(deleteTarget.id)} products currently reference this collection.`
                  : 'No products currently reference this collection.'
              }`
            : ''
        }
        confirmLabel="Delete Collection"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteSecTarget)}
        title={
          deleteSecTarget && DEFAULT_SECTION_SLUGS.has(deleteSecTarget.slug)
            ? 'Delete Default Section?'
            : 'Delete Section'
        }
        message={
          deleteSecTarget
            ? DEFAULT_SECTION_SLUGS.has(deleteSecTarget.slug)
              ? `"${deleteSecTarget.name}" is one of the 4 default storefront sections. You can disable it instead of deleting it. Are you sure you want to permanently delete this empty default section?`
              : `Delete empty section "${deleteSecTarget.name}"?`
            : ''
        }
        confirmLabel="Delete Section"
        onConfirm={() => void handleConfirmDeleteSection()}
        onCancel={() => setDeleteSecTarget(null)}
      />
    </div>
  );
};
