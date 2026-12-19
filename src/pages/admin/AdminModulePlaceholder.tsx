import React from 'react';
import { Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { canEditModule } from '@/services';
import type { AdminModuleKey } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

interface AdminModulePlaceholderProps {
  moduleKey: AdminModuleKey;
  title: string;
  stepNote: string;
}

export const AdminModulePlaceholder: React.FC<AdminModulePlaceholderProps> = ({
  moduleKey,
  title,
  stepNote,
}) => {
  usePageMeta(`Admin — ${title}`, `${title} module (${stepNote})`);
  const { adminUser } = useAdminAuth();
  const hasEdit = canEditModule(adminUser, moduleKey);

  return (
    <div className="max-w-2xl mx-auto my-6 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center space-y-4 shadow-xs">
      <div className="w-12 h-12 mx-auto rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
        <Layers className="w-6 h-6" />
      </div>
      <div className="flex items-center justify-center gap-2">
        <span className="px-3 py-1 rounded-full bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-deep)]">
          Demo · {stepNote}
        </span>
        <span className="px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
          Permission: {hasEdit ? 'View & Edit' : 'View Only'}
        </span>
      </div>
      <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)]">{title}</h1>
      <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
        The navigation route, role permission guard, and activity logging infrastructure for{' '}
        <strong>{title}</strong> are active. The full interactive screen for this module is{' '}
        {stepNote.toLowerCase()}.
      </p>
      <Link
        to="/admin/dashboard"
        className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
      >
        Back to Dashboard
      </Link>
    </div>
  );
};
