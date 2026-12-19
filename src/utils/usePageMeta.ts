import { useEffect } from 'react';
import { useStore } from '@/context/StoreContext';

const DEFAULT_TITLE = 'Kids N Mom — Thoughtful Clothing for Little Ones & Mothers';
const DEFAULT_DESCRIPTION =
  'Boutique maternity wear, organic baby & kids clothing, and Mom & Me twinning collections. Phase 1 demo storefront.';

export function usePageMeta(title?: string, description?: string): void {
  const { settings } = useStore();

  const brandName = settings?.brandName || 'Kids N Mom';
  const baseTitle = settings?.seoTitle || DEFAULT_TITLE;
  const baseDescription = settings?.seoDescription || DEFAULT_DESCRIPTION;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = title ? `${title} | ${brandName}` : baseTitle;

    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute('content', description || baseDescription);
    }
  }, [title, description, brandName, baseTitle, baseDescription]);
}
