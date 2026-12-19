import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { ADMIN_MODULES, canAccessModule } from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

interface AdminAccessDeniedPageProps {
  moduleLabel: string;
}

export const AdminAccessDeniedPage: React.FC<AdminAccessDeniedPageProps> = ({
  moduleLabel,
}) => {
  usePageMeta('Admin — Access Denied', 'You do not have permission to open this admin module.');
  const { adminUser } = useAdminAuth();

  const fallback =
    ADMIN_MODULES.find((m) => canAccessModule(adminUser, m.key))?.path ?? '/admin/login';

  return (
    <div className="max-w-lg mx-auto my-10 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center space-y-4 shadow-xs">
      <div className="w-14 h-14 mx-auto rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center">
        <ShieldAlert className="w-7 h-7" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent)]">
        Access Denied
      </p>
      <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)]">
        Permission Required
      </h1>
      <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
        Your current account (<strong>{adminUser?.name ?? 'Staff'}</strong> · Role:{' '}
        <span className="uppercase">{adminUser?.role ?? 'staff'}</span>) does not have permission
        to open the <strong>{moduleLabel}</strong> module. The Store Owner can update staff
        permissions in Settings.
      </p>
      <Link
        to={fallback}
        className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
      >
        Return to Allowed Dashboard
      </Link>
    </div>
  );
};
