import React, { useCallback, useEffect, useState } from 'react';
import { CollectionTiles } from '@/components/home/CollectionTiles';
import { HeroSlider } from '@/components/home/HeroSlider';
import { InstagramSection } from '@/components/home/InstagramSection';
import { LifestyleStrip } from '@/components/home/LifestyleStrip';
import { NewsletterBar } from '@/components/home/NewsletterBar';
import { TestimonialsSection } from '@/components/home/TestimonialsSection';
import { TrustBadges } from '@/components/home/TrustBadges';
import { ProductCarousel } from '@/components/product/ProductCarousel';
import { useStore } from '@/context/StoreContext';
import {
  getBanners,
  getHomeContent,
  getProducts,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { HeroBanner, HomeContent, Product } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

export const HomePage: React.FC = () => {
  const { settings } = useStore();
  usePageMeta(
    undefined,
    settings?.tagline ??
      'Boutique maternity wear, organic baby & kids clothing, and Mom & Me twinning collections.'
  );
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [homeContent, setHomeContent] = useState<HomeContent | null>(null);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [twinningProducts, setTwinningProducts] = useState<Product[]>([]);

  const loadHomeData = useCallback(async () => {
    const [loadedBanners, loadedContent, arrivals, sellers, twinning] = await Promise.all([
      getBanners(false),
      getHomeContent(),
      getProducts({ tag: 'new', sortBy: 'newest' }),
      getProducts({ tag: 'bestseller', sortBy: 'popularity' }),
      getProducts({ categorySlug: 'mom-and-me', sortBy: 'featured' }),
    ]);

    setBanners(loadedBanners);
    setHomeContent(loadedContent);
    setNewArrivals(arrivals);
    setBestSellers(sellers);
    setTwinningProducts(twinning);
  }, []);

  useEffect(() => {
    void loadHomeData();
    const handleUpdate = () => {
      void loadHomeData();
    };
    window.addEventListener(STORE_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, handleUpdate);
  }, [loadHomeData]);

  const firstTilePair =
    homeContent?.collectionTiles.filter((t) => t.pairGroup === 1) ?? [];
  const secondTilePair =
    homeContent?.collectionTiles.filter((t) => t.pairGroup === 2) ?? [];

  return (
    <div>
      {/* 1. Full-width Hero Banner Slider */}
      <HeroSlider banners={banners} />

      {/* 2. Brand Introduction */}
      {homeContent && (
        <section className="py-10 sm:py-12 px-4 sm:px-6 text-center max-w-3xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--color-deep-muted)] mb-2">
            {settings?.brandName ?? 'Kids N Mom'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[var(--color-deep)] mb-3">
            {homeContent.brandIntroHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
            {homeContent.brandIntroText}
          </p>
        </section>
      )}

      {/* 3. Paired Collection Tiles (Group 1) */}
      <CollectionTiles tiles={firstTilePair} />

      {/* 4. New Arrivals Carousel */}
      <ProductCarousel
        title={homeContent?.newArrivalsHeading || 'New Arrivals'}
        subtitle={
          homeContent?.newArrivalsSubheading ||
          'Freshly stitched organic cotton & muslin silhouettes'
        }
        viewAllLink="/shop?tag=new"
        products={newArrivals}
      />

      {/* 5. Paired Collection Tiles (Group 2) */}
      <CollectionTiles tiles={secondTilePair} />

      {/* 6. Best Sellers Carousel */}
      <ProductCarousel
        title={homeContent?.bestSellersHeading || 'Best Sellers'}
        subtitle={
          homeContent?.bestSellersSubheading ||
          'Most-loved essentials chosen by mothers & families'
        }
        viewAllLink="/shop?tag=bestseller"
        products={bestSellers}
      />

      {/* 7. Full-width Lifestyle Photo Strip */}
      {homeContent && (
        <LifestyleStrip
          image={homeContent.lifestyleStripImage}
          heading={homeContent.lifestyleStripHeading}
          subtext={homeContent.lifestyleStripSubtext}
        />
      )}

      {/* 8. Mom & Me Twinning Carousel */}
      <ProductCarousel
        title={homeContent?.twinningHeading || 'Mom & Me Twinning'}
        subtitle={
          homeContent?.twinningSubheading || 'Coordinated dresses, ethnic sets & weekend lounge'
        }
        viewAllLink="/collections/mom-and-me"
        products={twinningProducts}
      />

      {/* 9. We Care For Our Customers */}
      <TrustBadges />

      {/* 10. Customer Testimonials */}
      {homeContent && <TestimonialsSection testimonials={homeContent.testimonials} />}

      {/* 11. Instagram / Studio Journal */}
      {homeContent && (
        <InstagramSection
          posts={homeContent.instagramPosts}
          instagramUrl={settings?.socialLinks.instagram}
        />
      )}

      {/* 12. Newsletter Subscription */}
      <NewsletterBar />
    </div>
  );
};
