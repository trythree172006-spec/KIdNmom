import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getProducts } from '@/services';
import type { Product } from '@/types/store';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({ open, onClose }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    let active = true;
    if (!query.trim()) {
      setResults([]);
      return;
    }
    void getProducts({ search: query }).then((items) => {
      if (active) setResults(items.slice(0, 6));
    });
    return () => {
      active = false;
    };
  }, [query]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    onClose();
    navigate(q ? `/search?query=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Search store"
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-card)] border-b border-[var(--color-border)] shadow-lg px-4 sm:px-8 py-5"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto flex items-center gap-3">
          <Search className="w-5 h-5 text-[var(--color-deep-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search maternity dresses, muslin rompers, linen shirts…"
            className="flex-1 bg-[var(--color-card)] text-sm sm:text-base text-[var(--color-deep)] placeholder:text-[var(--color-deep-muted)] focus:outline-none py-1.5"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-semibold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
          >
            Search
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </form>

        {query.trim() && (
          <div className="max-w-3xl mx-auto mt-4 pt-4 border-t border-[var(--color-border)]">
            {results.length === 0 ? (
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                No matching items found for “{query}”. Press Search to browse all products.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {results.map((item) => (
                  <Link
                    key={item.id}
                    to={`/products/${item.slug}`}
                    onClick={onClose}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-[var(--color-bg)] transition"
                  >
                    <img
                      src={item.colours[0]?.images[0]}
                      alt={item.name}
                      className="w-12 h-16 object-cover rounded-lg bg-[var(--color-bg)] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--color-deep)] truncate">
                        {item.name}
                      </p>
                      <p className="text-xs font-bold text-[var(--color-accent)] mt-0.5">
                        ₹{item.sellingPrice.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
