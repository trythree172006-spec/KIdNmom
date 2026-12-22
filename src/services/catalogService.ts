import {
  apiDelete,
  apiDownloadCsv,
  ApiError,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  apiUploadFile,
} from '@/api/client';
import type {
  Category,
  Product,
  ProductFilterParams,
  ProductReview,
  Section,
} from '@/types/store';
import { emitStoreUpdate, STORE_KEYS } from './db';

export function getTotalProductStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
}

export function isProductInStock(product: Product): boolean {
  return getTotalProductStock(product) > 0;
}

export async function getSections(includeDisabled = false): Promise<Section[]> {
  if (includeDisabled) {
    try {
      const res = await apiGet<{ sections: Section[] }>('/admin/sections');
      return res.sections;
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        const pub = await apiGet<{ sections: Section[] }>('/sections');
        return pub.sections;
      }
      throw err;
    }
  }

  const res = await apiGet<{ sections: Section[] }>('/sections');
  return res.sections;
}

export async function getSectionBySlug(slug: string): Promise<Section | null> {
  try {
    const res = await apiGet<{ section: Section }>(`/sections/${encodeURIComponent(slug)}`);
    return res.section;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function createSection(
  input: Omit<Section, 'id' | 'createdAt' | 'updatedAt' | 'collections' | 'collectionCount'>
): Promise<Section> {
  const res = await apiPost<{ section: Section }>('/admin/sections', input);
  emitStoreUpdate(STORE_KEYS.categories);
  return res.section;
}

export async function updateSection(
  id: string,
  patch: Partial<Omit<Section, 'collections' | 'collectionCount'>>
): Promise<Section> {
  const res = await apiPut<{ section: Section }>(
    `/admin/sections/${encodeURIComponent(id)}`,
    patch
  );
  emitStoreUpdate(STORE_KEYS.categories);
  return res.section;
}

export async function reorderSections(ids: string[]): Promise<Section[]> {
  const res = await apiPut<{ sections: Section[] }>('/admin/sections/reorder', { ids });
  emitStoreUpdate(STORE_KEYS.categories);
  return res.sections;
}

export async function deleteSection(id: string): Promise<void> {
  await apiDelete<{ deleted: boolean }>(`/admin/sections/${encodeURIComponent(id)}`);
  emitStoreUpdate(STORE_KEYS.categories);
}

export async function getCategories(includeDisabled = false): Promise<Category[]> {
  if (includeDisabled) {
    try {
      const res = await apiGet<{ categories: Category[] }>('/admin/categories');
      return res.categories;
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        const pub = await apiGet<{ categories: Category[] }>('/categories');
        return pub.categories;
      }
      throw err;
    }
  }

  const res = await apiGet<{ categories: Category[] }>('/categories');
  return res.categories;
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  try {
    const res = await apiGet<{ category: Category }>(`/categories/${encodeURIComponent(slug)}`);
    return res.category;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function createCategory(
  input: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Category> {
  const res = await apiPost<{ category: Category }>('/admin/categories', input);
  emitStoreUpdate(STORE_KEYS.categories);
  return res.category;
}

export async function updateCategory(id: string, patch: Partial<Category>): Promise<Category> {
  const res = await apiPut<{ category: Category }>(
    `/admin/categories/${encodeURIComponent(id)}`,
    patch
  );
  emitStoreUpdate(STORE_KEYS.categories);
  return res.category;
}

export async function deleteCategory(id: string): Promise<void> {
  await apiDelete<{ deleted: boolean }>(`/admin/categories/${encodeURIComponent(id)}`);
  emitStoreUpdate(STORE_KEYS.categories);
}

function buildProductQueryString(filters?: ProductFilterParams): string {
  const params = new URLSearchParams();
  if (filters?.sectionSlug) params.set('sectionSlug', filters.sectionSlug);
  if (filters?.categorySlug) params.set('categorySlug', filters.categorySlug);
  if (filters?.subcategory) params.set('subcategory', filters.subcategory);
  if (filters?.search) params.set('search', filters.search);
  if (filters?.inStockOnly) params.set('inStockOnly', '1');
  if (filters?.outOfStockOnly) params.set('outOfStockOnly', '1');
  if (typeof filters?.minPrice === 'number') params.set('minPrice', String(filters.minPrice));
  if (typeof filters?.maxPrice === 'number') params.set('maxPrice', String(filters.maxPrice));
  if (filters?.sizes && filters.sizes.length > 0) params.set('sizes', filters.sizes.join(','));
  if (filters?.colours && filters.colours.length > 0) {
    params.set('colours', filters.colours.join(','));
  }
  if (filters?.tag) params.set('tag', filters.tag);
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);
  params.set('limit', '200');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function getProducts(filters?: ProductFilterParams): Promise<Product[]> {
  const qs = buildProductQueryString(filters);

  if (filters?.includeDisabled) {
    try {
      const res = await apiGet<{ products: Product[] }>(`/admin/products${qs}`);
      return res.products;
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        try {
          const inv = await apiGet<{ products: Product[] }>('/admin/inventory');
          return inv.products;
        } catch {
          const pub = await apiGet<{ products: Product[] }>(`/products${qs}`);
          return pub.products;
        }
      }
      throw err;
    }
  }

  const res = await apiGet<{ products: Product[] }>(`/products${qs}`);
  return res.products;
}

export async function getInventoryProducts(): Promise<Product[]> {
  const res = await apiGet<{ products: Product[] }>('/admin/inventory');
  return res.products;
}

export async function getProductById(id: string): Promise<Product | null> {
  try {
    const res = await apiGet<{ product: Product }>(`/products/${encodeURIComponent(id)}`);
    return res.product;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  try {
    const res = await apiGet<{ product: Product }>(`/products/${encodeURIComponent(slug)}`);
    return res.product;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getRelatedProducts(productId: string, limit = 8): Promise<Product[]> {
  const res = await apiGet<{ products: Product[] }>(
    `/products/${encodeURIComponent(productId)}/related?limit=${limit}`
  );
  return res.products;
}

export async function createProduct(
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Product> {
  const res = await apiPost<{ product: Product }>('/admin/products', input);
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function updateProduct(id: string, patch: Partial<Product>): Promise<Product> {
  const res = await apiPut<{ product: Product }>(
    `/admin/products/${encodeURIComponent(id)}`,
    patch
  );
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function bulkSetProductsEnabled(ids: string[], enabled: boolean): Promise<void> {
  await apiPost<{ updatedCount: number }>('/admin/products/bulk-enabled', { ids, enabled });
  emitStoreUpdate(STORE_KEYS.products);
}

export async function duplicateProduct(id: string): Promise<Product> {
  const res = await apiPost<{ product: Product }>(
    `/admin/products/${encodeURIComponent(id)}/duplicate`,
    {}
  );
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function deleteProduct(id: string): Promise<void> {
  await apiDelete<{ deleted: boolean }>(`/admin/products/${encodeURIComponent(id)}`);
  emitStoreUpdate(STORE_KEYS.products);
}

export async function updateVariantStock(
  productId: string,
  variantSku: string,
  stock: number
): Promise<Product> {
  const res = await apiPatch<{ product: Product }>('/admin/inventory/variant', {
    productId,
    variantSku,
    stock: Math.floor(stock),
  });
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function uploadCatalogImage(
  file: File,
  bucket: 'products' | 'size-charts' | 'categories' | 'sections' = 'products'
): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are permitted.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image file must be 5 MB or smaller.');
  }

  const formData = new FormData();
  formData.append('bucket', bucket);
  formData.append('file', file);

  const res = await apiUploadFile<{ url: string }>('/admin/upload', formData);
  return res.url;
}

export async function exportProductsCsvFromApi(): Promise<void> {
  await apiDownloadCsv(
    '/admin/products/export.csv',
    `kids-n-mom-products-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export async function exportInventoryCsvFromApi(params?: {
  search?: string;
  categoryId?: string;
  stockFilter?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.categoryId) qs.set('categoryId', params.categoryId);
  if (params?.stockFilter) qs.set('stockFilter', params.stockFilter);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  await apiDownloadCsv(
    `/admin/inventory/export.csv${query}`,
    `kids-n-mom-inventory-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export async function addProductReview(
  productId: string,
  reviewInput: Omit<ProductReview, 'id' | 'productId' | 'date' | 'status'>
): Promise<Product> {
  const res = await apiPost<{ product: Product }>(
    `/products/${encodeURIComponent(productId)}/reviews`,
    reviewInput
  );
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function updateProductReviewStatus(
  _productId: string,
  reviewId: string,
  status: 'approved' | 'rejected' | 'pending'
): Promise<Product> {
  const res = await apiPatch<{ product: Product }>(
    `/admin/reviews/${encodeURIComponent(reviewId)}/status`,
    { status }
  );
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}

export async function deleteProductReview(
  _productId: string,
  reviewId: string
): Promise<Product> {
  const res = await apiDelete<{ product: Product }>(
    `/admin/reviews/${encodeURIComponent(reviewId)}`
  );
  emitStoreUpdate(STORE_KEYS.products);
  return res.product;
}
