import React, { useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { addProductReview } from '@/services';
import type { Product, ProductReview } from '@/types/store';

interface ReviewSectionProps {
  product: Product;
  onProductUpdated: (updated: Product) => void;
}

export const ReviewSection: React.FC<ReviewSectionProps> = ({
  product,
  onProductUpdated,
}) => {
  const { showToast } = useStore();
  const [formOpen, setFormOpen] = useState(false);
  const [author, setAuthor] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedNote, setSubmittedNote] = useState(false);

  const approvedReviews = product.reviews.filter((r) => r.status === 'approved');
  const visibleReviews: ProductReview[] = approvedReviews;
  const displayCount = approvedReviews.length;
  const avgScore =
    displayCount > 0
      ? (approvedReviews.reduce((sum, r) => sum + r.rating, 0) / displayCount).toFixed(1)
      : '0.0';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !title.trim() || !comment.trim()) {
      setError('Please enter your name, review headline, and comment.');
      return;
    }

    const updated = await addProductReview(product.id, {
      author: author.trim(),
      rating,
      title: title.trim(),
      comment: comment.trim(),
      verified: false,
    });

    onProductUpdated(updated);
    setAuthor('');
    setRating(5);
    setTitle('');
    setComment('');
    setError(null);
    setFormOpen(false);
    setSubmittedNote(true);
    showToast('Review saved locally — marked pending approval (Demo)', 'success');
  };

  return (
    <section
      id="reviews"
      className="py-10 border-t border-[var(--color-border)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
            Customer Reviews
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Verified sample feedback &amp; simulated local review submission
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((v) => !v);
            setSubmittedNote(false);
          }}
          className="self-start sm:self-auto px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
        >
          {formOpen ? 'Cancel' : 'Write a review'}
        </button>
      </div>

      {submittedNote && (
        <div className="mb-6 rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 text-xs sm:text-sm text-[var(--color-deep)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Thank you! Your simulated review has been saved locally and marked{' '}
            <strong>pending approval</strong>.
          </span>
        </div>
      )}

      {/* Rating Summary & Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mb-8 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6">
        <div className="md:col-span-4 flex flex-col justify-center items-start md:border-r md:border-[var(--color-border)] md:pr-6">
          <div className="text-4xl font-display font-semibold text-[var(--color-deep)]">
            {avgScore}
            <span className="text-lg text-[var(--color-deep-muted)]"> / 5</span>
          </div>
          <div className="flex items-center gap-1 text-[var(--color-primary)] my-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  star <= Math.round(Number(avgScore)) ? 'fill-current' : 'opacity-30'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-[var(--color-deep-muted)]">
            Based on {displayCount} approved {displayCount === 1 ? 'review' : 'reviews'}
          </p>
        </div>

        <div className="md:col-span-8 space-y-2 flex flex-col justify-center">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = approvedReviews.filter((r) => r.rating === stars).length;
            const pct = displayCount > 0 ? Math.round((count / displayCount) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="w-10 text-[var(--color-deep)] font-medium">{stars} star</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--color-bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right text-[var(--color-deep-muted)]">{count}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Write a Review Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mb-8 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4"
        >
          <h3 className="font-display text-xl font-semibold text-[var(--color-deep)]">
            Write a Review (Demo)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rev-author" className="block text-xs font-semibold mb-1.5">
                Your Name
              </label>
              <input
                id="rev-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Ananya S."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold mb-1.5">Rating</span>
              <div className="flex items-center gap-1.5 py-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 cursor-pointer text-[var(--color-primary)]"
                  >
                    <Star className={`w-5 h-5 ${star <= rating ? 'fill-current' : 'opacity-30'}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="rev-title" className="block text-xs font-semibold mb-1.5">
              Review Title
            </label>
            <input
              id="rev-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summary of your experience"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label htmlFor="rev-comment" className="block text-xs font-semibold mb-1.5">
              Review Details
            </label>
            <textarea
              id="rev-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share thoughts on fabric, fit, and sizing…"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          {error && <p className="text-xs text-[var(--color-accent)]">{error}</p>}

          <button
            type="submit"
            className="px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
          >
            Submit Review
          </button>
        </form>
      )}

      {/* Review List */}
      {visibleReviews.length === 0 ? (
        <p className="text-sm text-[var(--color-deep-muted)] bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6">
          No reviews yet for this piece. Be the first to share your thoughts!
        </p>
      ) : (
        <div className="space-y-3">
          {visibleReviews.map((rev) => (
            <article
              key={rev.id}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5 text-[var(--color-primary)]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${star <= rev.rating ? 'fill-current' : 'opacity-25'}`}
                      />
                    ))}
                  </div>
                  <h4 className="text-sm font-semibold text-[var(--color-deep)]">{rev.title}</h4>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  {rev.status === 'pending' ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] font-semibold">
                      Pending approval (Demo)
                    </span>
                  ) : rev.verified ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] text-[var(--color-deep-muted)] font-medium">
                      Verified Sample Buyer
                    </span>
                  ) : null}
                  <span className="text-[var(--color-deep-muted)]">{rev.date}</span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-[var(--color-deep)] leading-relaxed">
                {rev.comment}
              </p>
              <p className="text-[11px] font-medium text-[var(--color-deep-muted)]">
                — {rev.author}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
