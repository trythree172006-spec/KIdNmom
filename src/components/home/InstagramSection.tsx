import React from 'react';
import { Instagram } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { InstagramPost } from '@/types/store';

interface InstagramSectionProps {
  posts: InstagramPost[];
  instagramUrl?: string;
}

export const InstagramSection: React.FC<InstagramSectionProps> = ({
  posts,
  instagramUrl,
}) => {
  if (posts.length === 0) return null;

  return (
    <section className="py-10 sm:py-12 bg-[var(--color-card)] border-t border-[var(--color-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--color-deep-muted)] mb-1">
              Styled by You
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
              Follow Our Studio Journal
            </h2>
          </div>

          <a
            href={instagramUrl ?? 'https://instagram.com'}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)] transition"
          >
            <Instagram className="w-4 h-4" />
            <span>{posts[0]?.handle ?? '@kidsnmom_placeholder'}</span>
          </a>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {posts.map((post) => (
            <Link
              key={post.id}
              to={post.link}
              className="group relative aspect-square rounded-2xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)]"
            >
              <img
                src={post.image}
                alt={post.caption}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-[var(--color-deep)]/75 to-transparent text-[var(--color-card)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <p className="text-[11px] font-medium line-clamp-2">{post.caption}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};
