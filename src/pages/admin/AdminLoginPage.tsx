import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { ADMIN_MODULES, canAccessModule } from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

export const AdminLoginPage: React.FC = () => {
  usePageMeta('Admin Login', 'Demo Admin Dashboard login for Kids N Mom.');

  const navigate = useNavigate();
  const { adminUser, loading, signIn } = useAdminAuth();
  const { settings, showToast } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && adminUser) {
      const firstAllowed = ADMIN_MODULES.find((m) => canAccessModule(adminUser, m.key));
      navigate(firstAllowed?.path ?? '/admin/dashboard', { replace: true });
    }
  }, [adminUser, loading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your admin email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await signIn(email, password);
      showToast(`Signed in as ${user.name}`, 'success');
      const firstAllowed = ADMIN_MODULES.find((m) => canAccessModule(user, m.key));
      navigate(firstAllowed?.path ?? '/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep)] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full space-y-5">
        <div className="text-center space-y-1.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-deep-muted)] hover:text-[var(--color-deep)] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </Link>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            {settings?.brandName ?? 'Kids N Mom'} Admin
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
            Store Management Dashboard
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--color-deep)]">
          <ShieldCheck className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
          <span>
            Authorized store owner and staff access only. Sessions are protected with secure HTTP-only cookies and role-based permissions.
          </span>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-7 shadow-sm space-y-5">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="adm-email"
                className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
              >
                Admin Email
              </label>
              <input
                id="adm-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourdomain.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="adm-password"
                className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
              >
                Password
              </label>
              <input
                id="adm-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="px-3.5 py-2 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-semibold"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Signing in…' : 'Sign In to Admin'}</span>
            </button>
          </form>
        </div>
      </div>
    </main>
  );
};
