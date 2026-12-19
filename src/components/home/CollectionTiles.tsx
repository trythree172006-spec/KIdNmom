import React from 'react';
import { Link } from 'react-router-dom';
import type { CollectionTile } from '@/types/store';

interface CollectionTilesProps {
  tiles: CollectionTile[];
}

export const CollectionTiles: React.FC<CollectionTilesProps> = ({ tiles }) => {
  if (tiles.length === 0) return null;

  return (
    <section className="py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {tiles.map((tile) => (
            <Link
              key={tile.id}
              to={tile.ctaLink}
              className="group relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] aspect-[4/3] sm:aspect-[16/11] flex items-end"
            >
              <img
                src={tile.image}
                alt={tile.title}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--color-card)]/92 via-[var(--color-card)]/40 to-transparent" />

              <div className="relative z-10 p-5 sm:p-8 w-full flex flex-col items-start gap-2">
                <h3 className="font-display italic text-2xl sm:text-4xl font-semibold text-[var(--color-deep)]">
                  {tile.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] max-w-sm">
                  {tile.subtitle}
                </p>
                <span className="mt-1 inline-flex items-center px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold tracking-wide group-hover:bg-[var(--color-primary-hover)] transition">
                  {tile.ctaText}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};
