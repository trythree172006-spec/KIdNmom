import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getCurrentAdminUser,
  loginAdmin,
  logoutAdmin,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { AdminUser } from '@/types/store';

interface AdminAuthContextValue {
  adminUser: AdminUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AdminUser>;
  signOut: () => Promise<void>;
  refreshAdminUser: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAdminUser = useCallback(async () => {
    const user = await getCurrentAdminUser();
    setAdminUser(user);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshAdminUser();

    const onUpdate = () => {
      void refreshAdminUser();
    };
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [refreshAdminUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const user = await loginAdmin(email, password);
    setAdminUser(user);
    return user;
  }, []);

  const signOut = useCallback(async () => {
    await logoutAdmin();
    setAdminUser(null);
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{
        adminUser,
        loading,
        signIn,
        signOut,
        refreshAdminUser,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  }
  return ctx;
}
