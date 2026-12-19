import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  createCategory,
  deleteCategory,
  getCategories,
  getProducts,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateCategory,
  uploadCatalogImage,
} from '@/services';
import type { Category, Product } from '@/types/store';
import { slugifyText } from '@/utils/csvExport';
import { usePageMeta } from '@/utils/usePageMeta';

export const AdminCategoriesPage: React.FC = () => {
  usePageMeta('Admin — Categories', 'Manage collections, subcategories, banners, and order.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'categories');

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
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

  const loadData = useCallback(async () => {
    const [cats, prods] = await Promise.all([
      getCategories(true),
      getProducts({ includeDisabled: true }),
    ]);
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

  const openCreateForm = () => {
    setEditingCat(null);
    setName('');
    setSlug('');
    setSlugManual(false);
    setTagline('');
    setDescription('');
    setDisplayOrder(String(categories.length + 1));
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

  const handleImageUpload = async (
    target: 'tile' | 'banner',
    file: File | undefined
  ) => {
    if (!canEdit || !file) return;
    try {
      const uploadedUrl = await uploadCatalogImage(file, 'categories');
      if (target === 'tile') setTileImage(uploadedUrl);
      else setBannerImage(uploadedUrl);
      showToast(
        `${target === 'tile' ? 'Category image' : 'Banner image'} uploaded to server`,
        'success'
      );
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
      setError('Category name and slug are required.');
      return;
    }

    try {
      const payload = {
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
        showToast(`Updated category "${cleanName}"`, 'success');
      } else {
        await createCategory(payload);
        await logAdminActivity({
          module: 'categories',
          action: 'Created Category',
          itemChanged: `${cleanName} (${cleanSlug})`,
        });
        showToast(`Created category "${cleanName}"`, 'success');
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save category.';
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
      showToast(err instanceof Error ? err.message : 'Unable to update category.', 'error');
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
      showToast(`Deleted category "${deleteTarget.name}"`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete category.', 'error');
      setDeleteTarget(null);
    }
  };

  const productCountFor = (catId: string) =>
    products.filter((p) => p.categoryId === catId).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Categories
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Renaming, reordering, or toggling categories updates the storefront header menu and
            filters automatically.
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
            View-Only Access
          </span>
        )}
      </div>

      {/* Add / Edit Form Panel */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSaveCategory(e)}
          className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4 shadow-xs"
          noValidate
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              {editingCat ? `Edit Category: ${editingCat.name}` : 'New Category'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close category form"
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
              <label className="block text-xs font-semibold mb-1.5">Category Name *</label>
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
              <label className="block text-xs font-semibold mb-1.5">Display Order</label>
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
                <span className="text-xs font-semibold">Category Tile Image</span>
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
                alt="Category tile preview"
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
                alt="Category banner preview"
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
                <span>{editingCat ? 'Save Category' : 'Create Category'}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* Categories Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading categories…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-3 font-semibold">Category</th>
                  <th className="py-3 px-3 font-semibold">Subcategories</th>
                  <th className="py-3 px-3 font-semibold">Products</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {categories.map((cat) => (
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
                          <p className="text-[11px] text-[var(--color-deep-muted)]">/{cat.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--color-deep-muted)]">
                      {cat.subcategories.length > 0
                        ? cat.subcategories.join(', ')
                        : 'None'}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? ${
                productCountFor(deleteTarget.id) > 0
                  ? `${productCountFor(deleteTarget.id)} products currently reference this category.`
                  : 'No products currently reference this category.'
              }`
            : ''
        }
        confirmLabel="Delete Category"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
