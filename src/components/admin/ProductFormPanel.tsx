import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { ALL_SIZES, SIZE_DISPLAY_LABELS } from '@/data/products';
import { createProduct, logAdminActivity, updateProduct, uploadCatalogImage } from '@/services';
import type {
  Category,
  Product,
  ProductColour,
  ProductSize,
  ProductVariant,
  Section,
  SizeChartRow,
} from '@/types/store';
import { slugifyText } from '@/utils/csvExport';

interface ProductFormPanelProps {
  initialProduct: Product | null;
  sections: Section[];
  categories: Category[];
  existingProducts: Product[];
  canEdit: boolean;
  onSaved: () => void;
  onCancel: () => void;
}

const DEFAULT_CHART_ROW = (size: ProductSize, label: string): SizeChartRow => ({
  size,
  label,
  chestOrBust: '36"',
  waist: '30"',
  length: '42"',
  ageOrFitNote: 'Standard Fit',
});

function pickDefaultCollection(secId: string, cats: Category[]): Category | undefined {
  if (!secId) return undefined;
  const matching = cats.filter((c) => c.sectionId === secId);
  if (matching.length === 0) return undefined;
  return (
    matching.find((c) => c.slug.startsWith('all-') || c.name.toLowerCase().startsWith('all ')) ??
    matching[0]
  );
}

export const ProductFormPanel: React.FC<ProductFormPanelProps> = ({
  initialProduct,
  sections,
  categories,
  existingProducts,
  canEdit,
  onSaved,
  onCancel,
}) => {
  const { showToast } = useStore();
  const isEditing = Boolean(initialProduct);

  const initialCategory = initialProduct
    ? categories.find((c) => c.id === initialProduct.categoryId)
    : undefined;
  const initialSectionId =
    initialProduct?.sectionId ??
    initialCategory?.sectionId ??
    sections.find((s) => s.enabled && categories.some((c) => c.sectionId === s.id))?.id ??
    sections.find((s) => s.enabled)?.id ??
    '';
  const selectableSections = useMemo(
    () =>
      sections.filter(
        (s) => s.enabled || (isEditing && initialSectionId !== '' && s.id === initialSectionId)
      ),
    [sections, isEditing, initialSectionId]
  );
  const defaultCategory = initialCategory ?? pickDefaultCollection(initialSectionId, categories);

  const [name, setName] = useState(initialProduct?.name ?? '');
  const [slug, setSlug] = useState(initialProduct?.slug ?? '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(initialProduct));
  const [sku, setSku] = useState(
    initialProduct?.sku ?? `KNM-NEW-${String(Date.now()).slice(-4)}`
  );
  const [productCode, setProductCode] = useState(initialProduct?.productCode ?? '');
  const [shortTagline, setShortTagline] = useState(initialProduct?.shortTagline ?? '');
  const [description, setDescription] = useState(initialProduct?.description ?? '');
  const [sectionId, setSectionId] = useState(initialSectionId);
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ?? defaultCategory?.id ?? ''
  );
  const [subcategory, setSubcategory] = useState(initialProduct?.subcategory ?? '');
  const [fabric, setFabric] = useState(initialProduct?.fabric ?? '100% Organic Cotton');
  const [fitType, setFitType] = useState(initialProduct?.fitType ?? 'Relaxed Comfort Fit');
  const [careInstructions, setCareInstructions] = useState(
    initialProduct?.careInstructions ?? 'Gentle cold wash, dry in shade'
  );

  const [originalPrice, setOriginalPrice] = useState<string>(
    String(initialProduct?.originalPrice ?? 1499)
  );
  const [sellingPrice, setSellingPrice] = useState<string>(
    String(initialProduct?.sellingPrice ?? 1199)
  );
  const [discountPercent, setDiscountPercent] = useState<string>(
    String(initialProduct?.discountPercent ?? 20)
  );

  const [isNewArrival, setIsNewArrival] = useState(initialProduct?.isNewArrival ?? true);
  const [isBestSeller, setIsBestSeller] = useState(initialProduct?.isBestSeller ?? false);
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [isTrending, setIsTrending] = useState(initialProduct?.isTrending ?? false);
  const [enabled, setEnabled] = useState(initialProduct?.enabled ?? true);

  const [specifications, setSpecifications] = useState<{ label: string; value: string }[]>(
    initialProduct?.specifications ?? [
      { label: 'Fabric', value: '100% Organic Cotton' },
      { label: 'Fit', value: 'Relaxed Comfort Fit' },
    ]
  );

  const [activeSizes, setActiveSizes] = useState<ProductSize[]>(
    initialProduct?.sizes ?? ['XS', 'S', 'M', 'L', 'XL']
  );
  const [sizeLabels, setSizeLabels] = useState<Record<ProductSize, string>>(() => {
    const map = {} as Record<ProductSize, string>;
    for (const sz of ALL_SIZES) {
      map[sz] = initialProduct?.sizeLabels?.[sz] ?? SIZE_DISPLAY_LABELS[sz];
    }
    return map;
  });

  const [colours, setColours] = useState<ProductColour[]>(
    initialProduct?.colours ?? [
      {
        name: 'Ivory',
        hex: '#F3EDE2',
        images: ['/placeholders/products/prod-01-ivory-1.svg'],
      },
    ]
  );

  const [newColourName, setNewColourName] = useState('');
  const [newColourHex, setNewColourHex] = useState('#D81B60');

  // Stock map keyed by `${colour}::${size}`
  const [stockMap, setStockMap] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    if (initialProduct) {
      for (const v of initialProduct.variants) {
        map[`${v.colour}::${v.size}`] = Math.max(0, v.stock);
      }
    } else {
      for (const sz of ['XS', 'S', 'M', 'L', 'XL'] as ProductSize[]) {
        map[`Ivory::${sz}`] = 5;
      }
    }
    return map;
  });

  const [sizeChartImage, setSizeChartImage] = useState<string | undefined>(
    initialProduct?.sizeChartImage
  );
  const [sizeChartRows, setSizeChartRows] = useState<SizeChartRow[]>(() => {
    if (initialProduct?.sizeChart?.length) return initialProduct.sizeChart;
    return ALL_SIZES.map((sz) => DEFAULT_CHART_ROW(sz, SIZE_DISPLAY_LABELS[sz]));
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => (sectionId ? categories.filter((c) => c.sectionId === sectionId) : []),
    [categories, sectionId]
  );

  const selectedCategory = useMemo(
    () => filteredCategories.find((c) => c.id === categoryId) ?? categories.find((c) => c.id === categoryId),
    [filteredCategories, categories, categoryId]
  );

  // Sync defaults if sections/collections finish loading after the form mounts
  useEffect(() => {
    if (!sectionId && selectableSections.length > 0) {
      const catSec = categoryId
        ? categories.find((c) => c.id === categoryId)?.sectionId
        : null;
      const nextSec =
        (catSec && selectableSections.some((s) => s.id === catSec) ? catSec : null) ??
        selectableSections.find((s) => categories.some((c) => c.sectionId === s.id))?.id ??
        selectableSections[0].id;
      setSectionId(nextSec);
    }
  }, [sectionId, categoryId, selectableSections, categories]);

  useEffect(() => {
    if (sectionId && !categoryId) {
      const defCol = pickDefaultCollection(sectionId, categories);
      if (defCol) {
        setCategoryId(defCol.id);
      }
    }
  }, [sectionId, categoryId, categories]);

  // Two-way pricing sync
  const handleOriginalPriceChange = (raw: string) => {
    setOriginalPrice(raw);
    const orig = Number(raw);
    const sell = Number(sellingPrice);
    if (!Number.isNaN(orig) && orig > 0 && !Number.isNaN(sell)) {
      const pct = Math.max(0, Math.round(((orig - sell) / orig) * 100));
      setDiscountPercent(String(pct));
    }
  };

  const handleSellingPriceChange = (raw: string) => {
    setSellingPrice(raw);
    const orig = Number(originalPrice);
    const sell = Number(raw);
    if (!Number.isNaN(orig) && orig > 0 && !Number.isNaN(sell)) {
      const pct = Math.max(0, Math.round(((orig - sell) / orig) * 100));
      setDiscountPercent(String(pct));
    }
  };

  const handleDiscountChange = (raw: string) => {
    setDiscountPercent(raw);
    const orig = Number(originalPrice);
    const pct = Number(raw);
    if (!Number.isNaN(orig) && orig >= 0 && !Number.isNaN(pct)) {
      const clamped = Math.max(0, Math.min(99, pct));
      setSellingPrice(String(Math.round(orig * (1 - clamped / 100))));
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugManuallyEdited) {
      setSlug(slugifyText(val));
    }
  };

  const handleSectionChange = (nextSecId: string) => {
    setSectionId(nextSecId);
    const defCol = pickDefaultCollection(nextSecId, categories);
    setCategoryId(defCol?.id ?? '');
    setSubcategory('');
  };

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
  };

  const toggleSize = (sz: ProductSize) => {
    if (!canEdit) return;
    setActiveSizes((prev) => {
      const exists = prev.includes(sz);
      const next = exists ? prev.filter((s) => s !== sz) : [...prev, sz];
      // Sort canonically XS..XXL
      return ALL_SIZES.filter((s) => next.includes(s));
    });
  };

  const handleAddColour = () => {
    if (!canEdit) return;
    const cleanName = newColourName.trim();
    if (!cleanName) {
      showToast('Enter a colour name before adding', 'error');
      return;
    }
    if (colours.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
      showToast(`Colour "${cleanName}" is already added`, 'error');
      return;
    }

    const fallbackImg =
      colours[0]?.images[0] ?? '/placeholders/products/prod-01-ivory-1.svg';
    setColours((prev) => [
      ...prev,
      { name: cleanName, hex: newColourHex, images: [fallbackImg] },
    ]);
    setStockMap((prev) => {
      const next = { ...prev };
      for (const sz of activeSizes) {
        next[`${cleanName}::${sz}`] = next[`${cleanName}::${sz}`] ?? 5;
      }
      return next;
    });
    setNewColourName('');
  };

  const handleRemoveColour = (colourName: string) => {
    if (!canEdit) return;
    if (colours.length <= 1) {
      showToast('At least one colour is required per product', 'error');
      return;
    }
    setColours((prev) => prev.filter((c) => c.name !== colourName));
  };

  const handleUploadColourImages = async (
    colourName: string,
    files: FileList | null
  ) => {
    if (!canEdit || !files || files.length === 0) return;
    try {
      const uploadedList: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadCatalogImage(file, 'products');
        uploadedList.push(url);
      }
      setColours((prev) =>
        prev.map((c) =>
          c.name === colourName
            ? { ...c, images: [...c.images, ...uploadedList] }
            : c
        )
      );
      showToast(
        `Uploaded ${uploadedList.length} image${uploadedList.length > 1 ? 's' : ''} to server`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleMoveColourImage = (
    colourName: string,
    imgIdx: number,
    direction: -1 | 1
  ) => {
    if (!canEdit) return;
    setColours((prev) =>
      prev.map((c) => {
        if (c.name !== colourName) return c;
        const targetIdx = imgIdx + direction;
        if (targetIdx < 0 || targetIdx >= c.images.length) return c;
        const nextImages = [...c.images];
        const [moved] = nextImages.splice(imgIdx, 1);
        nextImages.splice(targetIdx, 0, moved);
        return { ...c, images: nextImages };
      })
    );
  };

  const handleRemoveColourImage = (colourName: string, imgIdx: number) => {
    if (!canEdit) return;
    setColours((prev) =>
      prev.map((c) => {
        if (c.name !== colourName) return c;
        if (c.images.length <= 1) {
          showToast('Each colour needs at least 1 image', 'error');
          return c;
        }
        return { ...c, images: c.images.filter((_, i) => i !== imgIdx) };
      })
    );
  };

  const handleSizeChartUpload = async (file: File | undefined) => {
    if (!canEdit || !file) return;
    try {
      const url = await uploadCatalogImage(file, 'size-charts');
      setSizeChartImage(url);
      showToast('Size chart image uploaded to server', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Size chart upload failed.';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);

    const cleanName = name.trim();
    const cleanSlug = slugifyText(slug);
    const cleanSku = sku.trim().toUpperCase();
    const origNum = Number(originalPrice);
    const sellNum = Number(sellingPrice);

    if (!cleanName || !cleanSlug || !cleanSku) {
      setError('Product name, slug, and SKU are required.');
      return;
    }
    if (!sectionId || !selectableSections.some((s) => s.id === sectionId)) {
      setError('Please select an enabled section before saving.');
      return;
    }
    if (!categoryId || !filteredCategories.some((c) => c.id === categoryId)) {
      setError('Please select a collection within the chosen section.');
      return;
    }
    if (Number.isNaN(origNum) || origNum < 0 || Number.isNaN(sellNum) || sellNum < 0) {
      setError('Prices must be valid non-negative numbers.');
      return;
    }
    if (sellNum > origNum) {
      setError('Selling price cannot be higher than original price.');
      return;
    }
    if (activeSizes.length === 0) {
      setError('Select at least one size (XS–XXL).');
      return;
    }
    if (colours.length === 0 || colours.some((c) => c.images.length === 0)) {
      setError('Each colour must have at least one image.');
      return;
    }

    const selfId = initialProduct?.id;
    if (existingProducts.some((p) => p.id !== selfId && p.slug.toLowerCase() === cleanSlug)) {
      setError(`Slug "${cleanSlug}" already exists. Choose a unique slug.`);
      return;
    }
    if (existingProducts.some((p) => p.id !== selfId && p.sku.toLowerCase() === cleanSku.toLowerCase())) {
      setError(`SKU "${cleanSku}" already exists. Choose a unique SKU.`);
      return;
    }

    // Build synchronized variants matrix for active sizes x colours
    const variants: ProductVariant[] = [];
    for (const col of colours) {
      const colCode = col.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'CLR';
      for (const sz of activeSizes) {
        const rawStock = stockMap[`${col.name}::${sz}`] ?? 0;
        if (rawStock < 0 || Number.isNaN(rawStock)) {
          setError(`Stock cannot be negative (${col.name} · ${sz}).`);
          return;
        }
        variants.push({
          sku: `${cleanSku}-${colCode}-${sz}`,
          size: sz,
          colour: col.name,
          stock: Math.floor(rawStock),
        });
      }
    }

    // Build size chart rows matching active sizes with updated labels
    const finalSizeChart: SizeChartRow[] = activeSizes.map((sz) => {
      const existingRow = sizeChartRows.find((r) => r.size === sz);
      return {
        ...(existingRow ?? DEFAULT_CHART_ROW(sz, sizeLabels[sz] || sz)),
        size: sz,
        label: sizeLabels[sz] || sz,
      };
    });

    const cleanSpecs = specifications
      .filter((s) => s.label.trim() && s.value.trim())
      .map((s) => ({ label: s.label.trim(), value: s.value.trim() }));

    setSaving(true);
    try {
      const payload = {
        slug: cleanSlug,
        sku: cleanSku,
        productCode: productCode.trim() || null,
        name: cleanName,
        shortTagline: shortTagline.trim() || `${fabric.trim()} · ${fitType.trim()}`,
        description: description.trim() || cleanName,
        categoryId,
        subcategory: subcategory.trim(),
        originalPrice: Math.round(origNum),
        sellingPrice: Math.round(sellNum),
        discountPercent:
          origNum > 0 ? Math.max(0, Math.round(((origNum - sellNum) / origNum) * 100)) : 0,
        fabric: fabric.trim() || '100% Cotton',
        fitType: fitType.trim() || 'Comfort Fit',
        careInstructions: careInstructions.trim() || 'Gentle machine wash cold',
        specifications: cleanSpecs,
        sizeChart: finalSizeChart,
        sizeChartImage,
        sizeLabels,
        colours,
        sizes: activeSizes,
        variants,
        reviews: initialProduct?.reviews ?? [],
        ratingAvg: initialProduct?.ratingAvg ?? 4.8,
        popularityScore: initialProduct?.popularityScore ?? 85,
        isNewArrival,
        isBestSeller,
        isFeatured,
        isTrending,
        enabled,
      };

      if (isEditing && initialProduct) {
        await updateProduct(initialProduct.id, payload);
        await logAdminActivity({
          module: 'products',
          action: 'Updated Product',
          itemChanged: `${cleanName} (${cleanSku})`,
        });
        showToast(`Saved changes to ${cleanName}`, 'success');
      } else {
        await createProduct(payload);
        await logAdminActivity({
          module: 'products',
          action: 'Created Product',
          itemChanged: `${cleanName} (${cleanSku})`,
        });
        showToast(`Created product ${cleanName}`, 'success');
      }
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save product.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Products</span>
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
              {isEditing ? (canEdit ? 'Edit Product' : 'View Product') : 'Add New Product'}
            </h1>
          </div>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Product'}</span>
          </button>
        )}
      </div>

      {!canEdit && (
        <div className="rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 text-xs font-semibold text-[var(--color-deep)]">
          View-only permission: you can inspect this product’s details, but editing is restricted.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)] px-4 py-3 text-xs sm:text-sm font-semibold text-[var(--color-accent)]"
        >
          {error}
        </div>
      )}

      {/* Basic Info & Category */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
          Basic Details
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Product Name *</label>
            <input
              type="text"
              disabled={!canEdit}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Meadow Nursing Midi Dress"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">URL Slug *</label>
            <input
              type="text"
              disabled={!canEdit}
              value={slug}
              onChange={(e) => {
                setSlugManuallyEdited(true);
                setSlug(e.target.value);
              }}
              placeholder="meadow-nursing-midi-dress"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Product SKU *</label>
              <input
                type="text"
                disabled={!canEdit}
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="KNM-MAT-01"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm uppercase focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Product Code (Optional)
              </label>
              <input
                type="text"
                maxLength={40}
                disabled={!canEdit}
                value={productCode}
                onChange={(e) => setProductCode(e.target.value)}
                placeholder="e.g. KNM-101"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:col-span-2">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Section *</label>
              <select
                required
                disabled={!canEdit || selectableSections.length === 0}
                value={sectionId}
                onChange={(e) => handleSectionChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              >
                <option value="">
                  {selectableSections.length === 0 ? 'No enabled sections available' : 'Select a section…'}
                </option>
                {selectableSections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                    {!sec.enabled ? ' (Disabled)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Collection *</label>
              <select
                required
                disabled={!canEdit || !sectionId || filteredCategories.length === 0}
                value={categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              >
                <option value="">
                  {!sectionId
                    ? 'Select a section first'
                    : filteredCategories.length === 0
                      ? 'No collections in this section'
                      : 'Select a collection…'}
                </option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Subcategory (Optional)</label>
              <input
                type="text"
                disabled={!canEdit}
                list="knm-subcategory-list"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Optional, e.g. Maternity Dresses"
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
              <datalist id="knm-subcategory-list">
                {selectedCategory?.subcategories.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Short Tagline</label>
          <input
            type="text"
            disabled={!canEdit}
            value={shortTagline}
            onChange={(e) => setShortTagline(e.target.value)}
            placeholder="One-line highlight shown under product title"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Full Description</label>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detailed fabric, silhouette, and nursing/playwear notes…"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
          />
        </div>
      </section>

      {/* Pricing & Flags */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
            Pricing &amp; Discount (Two-Way Auto Sync)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Original MRP (₹) *</label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={originalPrice}
                onChange={(e) => handleOriginalPriceChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Selling Price (₹) *</label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={sellingPrice}
                onChange={(e) => handleSellingPriceChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-bold text-[var(--color-accent)] focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Discount %</label>
              <input
                type="number"
                min={0}
                max={99}
                disabled={!canEdit}
                value={discountPercent}
                onChange={(e) => handleDiscountChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-3">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
            Visibility &amp; Collections
          </h2>
          <div className="grid grid-cols-2 gap-2.5 text-xs sm:text-sm">
            {[
              { label: 'Enabled on Storefront', checked: enabled, set: setEnabled },
              { label: 'New Arrival', checked: isNewArrival, set: setIsNewArrival },
              { label: 'Best Seller', checked: isBestSeller, set: setIsBestSeller },
              { label: 'Featured', checked: isFeatured, set: setIsFeatured },
              { label: 'Trending', checked: isTrending, set: setIsTrending },
            ].map((flag) => (
              <label
                key={flag.label}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={flag.checked}
                  onChange={(e) => flag.set(e.target.checked)}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <span className="font-medium text-xs">{flag.label}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Fabric, Fit & Key-Value Specifications */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
          Fabric, Fit &amp; Specifications
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Fabric / Material</label>
            <input
              type="text"
              disabled={!canEdit}
              value={fabric}
              onChange={(e) => setFabric(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Fit Type</label>
            <input
              type="text"
              disabled={!canEdit}
              value={fitType}
              onChange={(e) => setFitType(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Wash Care</label>
            <input
              type="text"
              disabled={!canEdit}
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-primary)] disabled:opacity-70"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)]">
              Specifications (Key / Value)
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setSpecifications((prev) => [...prev, { label: '', value: '' }])
                }
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            {specifications.map((spec, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={spec.label}
                  onChange={(e) =>
                    setSpecifications((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, label: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Label (e.g. Closure)"
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={spec.value}
                  onChange={(e) =>
                    setSpecifications((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, value: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Value (e.g. Concealed Dual Zips)"
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                />
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      setSpecifications((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove specification row"
                    className="p-2 rounded-xl border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer self-start sm:self-auto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Colours & Multiple Images */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
              Colours &amp; Images
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
              JPG, PNG, or WebP (max 5 MB). Server resizes and re-encodes uploads into /uploads/.
              Image #1 is the primary card photo.
            </p>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={newColourHex}
                onChange={(e) => setNewColourHex(e.target.value)}
                aria-label="Pick colour swatch"
                className="w-9 h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] cursor-pointer"
              />
              <input
                type="text"
                value={newColourName}
                onChange={(e) => setNewColourName(e.target.value)}
                placeholder="New colour (e.g. Lavender)"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={handleAddColour}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Colour</span>
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {colours.map((col) => (
            <div
              key={col.name}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={col.hex}
                    onChange={(e) =>
                      setColours((prev) =>
                        prev.map((item) =>
                          item.name === col.name ? { ...item, hex: e.target.value } : item
                        )
                      )
                    }
                    className="w-7 h-7 rounded-full border border-[var(--color-border)] cursor-pointer"
                  />
                  <span className="text-sm font-bold text-[var(--color-deep)]">{col.name}</span>
                  <span className="text-xs text-[var(--color-deep-muted)]">
                    ({col.images.length} {col.images.length === 1 ? 'image' : 'images'})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Upload Photos</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          void handleUploadColourImages(col.name, e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}

                  {canEdit && colours.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveColour(col.name)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-semibold hover:bg-[var(--color-accent-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Colour</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {col.images.map((img, idx) => (
                  <div
                    key={`${col.name}-${idx}`}
                    className="rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] p-2 space-y-2"
                  >
                    <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-[var(--color-bg)]">
                      <img
                        src={img}
                        alt={`${col.name} preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-[9px] font-bold uppercase">
                          Main
                        </span>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveColourImage(col.name, idx, -1)}
                            aria-label="Move image earlier"
                            className="p-1 rounded bg-[var(--color-bg)] disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === col.images.length - 1}
                            onClick={() => handleMoveColourImage(col.name, idx, 1)}
                            aria-label="Move image later"
                            className="p-1 rounded bg-[var(--color-bg)] disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveColourImage(col.name, idx)}
                          aria-label="Delete image"
                          className="p-1 rounded text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sizes, Custom Labels & Variant Stock Grid */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
            Sizes, Custom Labels &amp; Stock Grid
          </h2>
          <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
            Toggle active sizes (XS to XXL), customize labels (e.g. S-36), and set stock for
            every size × colour combination.
          </p>
        </div>

        {/* Sizes & Custom Labels */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {ALL_SIZES.map((sz) => {
            const active = activeSizes.includes(sz);
            return (
              <div
                key={sz}
                className={`rounded-xl border p-3 space-y-2 ${
                  active
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                    : 'border-[var(--color-border)] bg-[var(--color-bg)] opacity-75'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={active}
                    onChange={() => toggleSize(sz)}
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                  <span className="text-xs font-bold text-[var(--color-deep)]">{sz}</span>
                </label>
                <input
                  type="text"
                  disabled={!canEdit || !active}
                  value={sizeLabels[sz]}
                  onChange={(e) =>
                    setSizeLabels((prev) => ({ ...prev, [sz]: e.target.value }))
                  }
                  placeholder={SIZE_DISPLAY_LABELS[sz]}
                  className="w-full px-2 py-1 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] text-[var(--color-deep)]"
                />
              </div>
            );
          })}
        </div>

        {/* Size x Colour Stock Matrix */}
        {activeSizes.length > 0 && (
          <div className="overflow-x-auto border border-[var(--color-border)] rounded-xl">
            <table className="w-full min-w-[540px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[var(--color-deep)]">
                  <th className="py-2.5 px-3 font-semibold">Colour</th>
                  {activeSizes.map((sz) => (
                    <th key={sz} className="py-2.5 px-3 font-semibold text-center">
                      {sizeLabels[sz] || sz}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {colours.map((col) => (
                  <tr key={col.name}>
                    <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-[var(--color-deep)]/25"
                          style={{ backgroundColor: col.hex }}
                        />
                        {col.name}
                      </span>
                    </td>
                    {activeSizes.map((sz) => {
                      const key = `${col.name}::${sz}`;
                      const val = stockMap[key] ?? 0;
                      return (
                        <td key={sz} className="py-2 px-2 text-center">
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit}
                            value={val}
                            onChange={(e) => {
                              const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                              setStockMap((prev) => ({ ...prev, [key]: next }));
                            }}
                            aria-label={`Stock for ${col.name} ${sz}`}
                            className={`w-16 px-2 py-1.5 rounded-lg border text-center font-semibold focus:outline-none focus:border-[var(--color-primary)] ${
                              val === 0
                                ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-accent)]'
                                : 'bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-deep)]'
                            }`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Size Chart Upload & Table */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
              Size Chart Upload &amp; Measurements
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Optional size chart image plus editable measurement table shown in the storefront Size
              Guide modal.
            </p>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Size Chart Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    void handleSizeChartUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              {sizeChartImage && (
                <button
                  type="button"
                  onClick={() => setSizeChartImage(undefined)}
                  className="px-3 py-2 rounded-full text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                >
                  Remove Image
                </button>
              )}
            </div>
          )}
        </div>

        {sizeChartImage && (
          <div className="max-w-sm rounded-xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg)] p-2">
            <img
              src={sizeChartImage}
              alt="Uploaded size chart preview"
              className="w-full max-h-56 object-contain"
            />
          </div>
        )}

        <div className="overflow-x-auto border border-[var(--color-border)] rounded-xl">
          <table className="w-full min-w-[560px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[var(--color-deep)]">
                <th className="py-2 px-3 font-semibold">Size</th>
                <th className="py-2 px-3 font-semibold">Chest / Bust</th>
                <th className="py-2 px-3 font-semibold">Waist</th>
                <th className="py-2 px-3 font-semibold">Length</th>
                <th className="py-2 px-3 font-semibold">Fit / Age Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {activeSizes.map((sz) => {
                const row =
                  sizeChartRows.find((r) => r.size === sz) ??
                  DEFAULT_CHART_ROW(sz, sizeLabels[sz] || sz);
                const updateRowField = (field: keyof SizeChartRow, val: string) => {
                  setSizeChartRows((prev) => {
                    const exists = prev.some((r) => r.size === sz);
                    if (!exists) {
                      return [...prev, { ...row, [field]: val }];
                    }
                    return prev.map((r) => (r.size === sz ? { ...r, [field]: val } : r));
                  });
                };

                return (
                  <tr key={sz}>
                    <td className="py-2 px-3 font-semibold">{sizeLabels[sz] || sz}</td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.chestOrBust}
                        onChange={(e) => updateRowField('chestOrBust', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[var(--color-bg)] border border-[var(--color-border)]"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.waist}
                        onChange={(e) => updateRowField('waist', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[var(--color-bg)] border border-[var(--color-border)]"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.length}
                        onChange={(e) => updateRowField('length', e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[var(--color-bg)] border border-[var(--color-border)]"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.ageOrFitNote}
                        onChange={(e) => updateRowField('ageOrFitNote', e.target.value)}
                        className="w-full min-w-[140px] px-2 py-1 rounded bg-[var(--color-bg)] border border-[var(--color-border)]"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {canEdit && (
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-full border border-[var(--color-border)] text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:bg-[var(--color-card)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-7 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Product'}</span>
          </button>
        </div>
      )}
    </form>
  );
};
