import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  LogOut,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  cancelMyOrder,
  changeCustomerPassword,
  deleteCustomerAddress,
  getMyOrders,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  requestPasswordReset,
  resetCustomerPassword,
  saveCustomerAddress,
  STORE_UPDATED_EVENT,
  submitReturnOrExchange,
  updateCustomerProfile,
} from '@/services';
import type { AddressFields, Order } from '@/types/store';
import { INDIAN_STATES } from '@/utils/cartPricing';
import { usePageMeta } from '@/utils/usePageMeta';

type AccountTab = 'orders' | 'addresses' | 'profile';

interface AddressFormState {
  id?: string;
  label: string;
  fullName: string;
  mobile: string;
  houseFlat: string;
  streetArea: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  country: string;
  isDefault: boolean;
}

const EMPTY_ADDRESS: AddressFormState = {
  label: 'Home',
  fullName: '',
  mobile: '',
  houseFlat: '',
  streetArea: '',
  landmark: '',
  city: '',
  district: '',
  state: '',
  pinCode: '',
  country: 'India',
  isDefault: true,
};

export const AccountPage: React.FC = () => {
  usePageMeta(
    'My Account',
    'Sign in to manage saved delivery addresses, view order history, and request cancellations or exchanges.'
  );

  const { customer, setCustomerState, settings, showToast } = useStore();
  const [searchParams] = useSearchParams();
  const currency = settings?.currencySymbol ?? '₹';

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(() =>
    searchParams.get('resetToken') ? 'reset' : 'login'
  );
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [resetEmail, setResetEmail] = useState(() => searchParams.get('resetEmail') ?? '');
  const [resetToken, setResetToken] = useState(() => searchParams.get('resetToken') ?? '');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Profile & change password state
  const [profileName, setProfileName] = useState('');
  const [profileMobile, setProfileMobile] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    if (customer) {
      setProfileName(customer.name);
      setProfileMobile(customer.mobile);
    }
  }, [customer]);

  // Account dashboard state
  const [activeTab, setActiveTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [expandedOrderNumber, setExpandedOrderNumber] = useState<string | null>(null);

  // Address form state
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [addressForm, setAddressForm] = useState<AddressFormState>(EMPTY_ADDRESS);
  const [addressError, setAddressError] = useState<string | null>(null);

  // Request cancel / return / exchange modal state
  const [actionOrder, setActionOrder] = useState<Order | null>(null);
  const [actionMode, setActionMode] = useState<'cancel' | 'return'>('return');
  const [requestType, setRequestType] = useState<'Return' | 'Size Exchange' | 'Product Exchange'>(
    'Size Exchange'
  );
  const [requestReason, setRequestReason] = useState('');
  const [requestNotes, setRequestNotes] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);

  const loadCustomerOrders = useCallback(async () => {
    if (!customer) {
      setOrders([]);
      return;
    }
    try {
      const mine = await getMyOrders();
      setOrders(mine);
    } catch {
      setOrders([]);
    }
  }, [customer]);

  useEffect(() => {
    void loadCustomerOrders();
    const onStore = () => void loadCustomerOrders();
    window.addEventListener(STORE_UPDATED_EVENT, onStore);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onStore);
  }, [loadCustomerOrders]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (!authIdentifier.trim()) {
      setAuthError('Enter your email address or 10-digit mobile number.');
      return;
    }
    if (!authPassword) {
      setAuthError('Enter your password.');
      return;
    }
    setAuthBusy(true);
    try {
      const profile = await loginCustomer(authIdentifier, authPassword);
      setCustomerState(profile);
      showToast(`Welcome back, ${profile.name}`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (regName.trim().length < 2) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setAuthError('Enter a valid email address.');
      return;
    }
    if (regMobile.replace(/\D/g, '').length !== 10) {
      setAuthError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (authPassword.length < 8) {
      setAuthError('Choose a password of at least 8 characters (including a letter and a number).');
      return;
    }
    setAuthBusy(true);
    try {
      const profile = await registerCustomer({
        name: regName,
        email: regEmail,
        mobile: regMobile,
        password: authPassword,
      });
      setCustomerState(profile);
      showToast(`Account created for ${profile.name}`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setAuthError('Enter a valid email address.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await requestPasswordReset(resetEmail);
      setAuthNotice(res.message);
      setAuthMode('reset');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send reset request.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (!resetEmail.trim() || !resetToken.trim() || resetNewPassword.length < 8) {
      setAuthError('Enter your email, reset token, and a new password (8+ characters with letters & numbers).');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await resetCustomerPassword({
        email: resetEmail,
        token: resetToken,
        newPassword: resetNewPassword,
      });
      setAuthNotice(res.message);
      setAuthIdentifier(resetEmail);
      setAuthPassword('');
      setResetToken('');
      setResetNewPassword('');
      setAuthMode('login');
      showToast('Password updated. Please sign in.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileName.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (profileMobile.replace(/\D/g, '').length !== 10) {
      showToast('Enter a valid 10-digit Indian mobile number.', 'error');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await updateCustomerProfile({
        name: profileName,
        mobile: profileMobile,
      });
      setCustomerState(updated);
      showToast('Profile details updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update profile.', 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPasswordInput || newPasswordInput.length < 8) {
      showToast('Enter your current password and a new password (8+ characters).', 'error');
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await changeCustomerPassword({
        currentPassword: currentPasswordInput,
        newPassword: newPasswordInput,
      });
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to change password.', 'error');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutCustomer();
    setCustomerState(null);
    showToast('Signed out', 'info');
  };

  const openNewAddressForm = () => {
    setAddressForm({
      ...EMPTY_ADDRESS,
      fullName: customer?.name ?? '',
      mobile: customer?.mobile ?? '',
      isDefault: (customer?.addresses.length ?? 0) === 0,
    });
    setAddressError(null);
    setAddressFormOpen(true);
  };

  const openEditAddressForm = (addr: AddressFields) => {
    setAddressForm({
      id: addr.id,
      label: addr.label ?? 'Home',
      fullName: addr.fullName,
      mobile: addr.mobile,
      houseFlat: addr.houseFlat,
      streetArea: addr.streetArea,
      landmark: addr.landmark,
      city: addr.city,
      district: addr.district,
      state: addr.state,
      pinCode: addr.pinCode,
      country: addr.country || 'India',
      isDefault: Boolean(addr.isDefault),
    });
    setAddressError(null);
    setAddressFormOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !addressForm.fullName.trim() ||
      addressForm.mobile.replace(/\D/g, '').length !== 10 ||
      !addressForm.houseFlat.trim() ||
      !addressForm.streetArea.trim() ||
      !addressForm.city.trim() ||
      !addressForm.district.trim() ||
      !addressForm.state.trim() ||
      !/^\d{6}$/.test(addressForm.pinCode.trim())
    ) {
      setAddressError(
        'Please complete all required address fields with a 10-digit mobile and 6-digit PIN code.'
      );
      return;
    }

    try {
      const updated = await saveCustomerAddress({
        ...addressForm,
        mobile: addressForm.mobile.replace(/\D/g, ''),
      });
      setCustomerState(updated);
      setAddressFormOpen(false);
      showToast('Delivery address saved', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save address.';
      setAddressError(msg);
      showToast(msg, 'error');
    }
  };

  const handleSetDefaultAddress = async (addr: AddressFields) => {
    try {
      const updated = await saveCustomerAddress({ ...addr, isDefault: true });
      setCustomerState(updated);
      showToast('Default address updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update default address.', 'error');
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    try {
      const updated = await deleteCustomerAddress(addressId);
      setCustomerState(updated);
      showToast('Address removed', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete address.', 'error');
    }
  };

  const openRequestModal = (order: Order, mode: 'cancel' | 'return') => {
    setActionOrder(order);
    setActionMode(mode);
    setRequestType('Size Exchange');
    setRequestReason('');
    setRequestNotes('');
    setRequestError(null);
  };

  const handleSubmitOrderRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionOrder) return;
    if (requestReason.trim().length < 4) {
      setRequestError('Please enter a brief reason (at least 4 characters).');
      return;
    }

    try {
      if (actionMode === 'cancel') {
        await cancelMyOrder(actionOrder.orderNumber, requestReason.trim());
        showToast(`Order ${actionOrder.orderNumber} cancelled (stock restored)`, 'info');
      } else {
        await submitReturnOrExchange(actionOrder.orderNumber, {
          type: requestType,
          reason: requestReason.trim(),
          notes: requestNotes.trim() || undefined,
        });
        showToast(`${requestType} request submitted for ${actionOrder.orderNumber}`, 'success');
      }
      setActionOrder(null);
      await loadCustomerOrders();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit request.';
      setRequestError(msg);
      showToast(msg, 'error');
    }
  };

  const canCancelOrder = (ord: Order) =>
    ['Pending', 'Confirmed', 'Processing', 'Packed'].includes(ord.status);

  const canReturnOrExchange = (ord: Order) =>
    ord.status === 'Delivered' && !ord.returnRequest;

  // Protected Account Gate: visitors not logged in see Login / Register
  if (!customer) {
    return (
      <div className="pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
          <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'My Account' }]} />
        </div>

        <section className="max-w-md mx-auto px-4 sm:px-6 py-6">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-8 shadow-xs space-y-5">
            <div className="text-center space-y-1.5">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-semibold text-[var(--color-deep)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                Customer Account
              </span>
              <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)]">
                {authMode === 'login' && 'Sign In'}
                {authMode === 'register' && 'Create Account'}
                {authMode === 'forgot' && 'Forgot Password'}
                {authMode === 'reset' && 'Reset Password'}
              </h1>
              <p className="text-xs text-[var(--color-deep-muted)]">
                Access saved delivery addresses, order history, and cancellation/exchange requests.
              </p>
            </div>

            {(authMode === 'login' || authMode === 'register') && (
              <div className="grid grid-cols-2 rounded-full bg-[var(--color-bg)] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                    setAuthNotice(null);
                  }}
                  className={`py-2 rounded-full transition cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[var(--color-card)] text-[var(--color-deep)] shadow-xs'
                      : 'text-[var(--color-deep-muted)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError(null);
                    setAuthNotice(null);
                  }}
                  className={`py-2 rounded-full transition cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-[var(--color-card)] text-[var(--color-deep)] shadow-xs'
                      : 'text-[var(--color-deep-muted)]'
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            {authNotice && (
              <p className="px-3.5 py-2.5 rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] text-xs font-medium text-[var(--color-deep)]">
                {authNotice}
              </p>
            )}

            {authMode === 'login' ? (
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="acc-login-id"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                  >
                    Email or Mobile Number
                  </label>
                  <input
                    id="acc-login-id"
                    type="text"
                    autoComplete="username"
                    value={authIdentifier}
                    onChange={(e) => setAuthIdentifier(e.target.value)}
                    placeholder="you@example.com or 9876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="acc-login-pass"
                      className="block text-xs font-semibold text-[var(--color-deep)]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(authIdentifier.includes('@') ? authIdentifier : '');
                        setAuthError(null);
                        setAuthNotice(null);
                        setAuthMode('forgot');
                      }}
                      className="text-[11px] font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="acc-login-pass"
                    type="password"
                    autoComplete="current-password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Signing in…' : 'Sign In'}
                </button>
              </form>
            ) : authMode === 'register' ? (
              <form onSubmit={(e) => void handleRegister(e)} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="acc-reg-name"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="acc-reg-name"
                    type="text"
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-reg-email"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="acc-reg-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-reg-mobile"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="acc-reg-mobile"
                    type="tel"
                    autoComplete="tel"
                    maxLength={10}
                    value={regMobile}
                    onChange={(e) =>
                      setRegMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-reg-pass"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Create Password
                  </label>
                  <input
                    id="acc-reg-pass"
                    type="password"
                    autoComplete="new-password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="8+ chars, with letter & number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Creating Account…' : 'Register & Sign In'}
                </button>
              </form>
            ) : authMode === 'forgot' ? (
              <form onSubmit={(e) => void handleForgotPassword(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="acc-forgot-email"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                  >
                    Account Email Address
                  </label>
                  <input
                    id="acc-forgot-email"
                    type="email"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Sending Token…' : 'Send Reset Token'}
                </button>

                <div className="flex justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthMode('login');
                    }}
                    className="font-semibold text-[var(--color-deep-muted)] hover:text-[var(--color-deep)] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthMode('reset');
                    }}
                    className="font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    Already have a token?
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="acc-reset-email"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="acc-reset-email"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-reset-token"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Reset Token (from email)
                  </label>
                  <input
                    id="acc-reset-token"
                    type="text"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-reset-newpass"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    New Password
                  </label>
                  <input
                    id="acc-reset-newpass"
                    type="password"
                    autoComplete="new-password"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="8+ chars, with letter & number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Resetting…' : 'Reset Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthMode('login');
                  }}
                  className="w-full text-center text-xs font-semibold text-[var(--color-deep-muted)] hover:text-[var(--color-deep)] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'My Account' }]} />
      </div>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Account Header */}
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
                Hello, {customer.name}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                {customer.email} · {customer.mobile}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-xs sm:text-sm font-semibold hover:bg-[var(--color-bg)] transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Order History ({orders.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('addresses')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === 'addresses'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>Saved Addresses ({customer.addresses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Profile</span>
          </button>
        </div>

        {/* TAB 1: ORDER HISTORY */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center space-y-3">
                <p className="text-sm text-[var(--color-deep-muted)]">
                  No orders linked to {customer.email} yet.
                </p>
                <Link
                  to="/shop"
                  className="inline-flex px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold"
                >
                  Browse Shop
                </Link>
              </div>
            ) : (
              orders.map((ord) => {
                const expanded = expandedOrderNumber === ord.orderNumber;
                return (
                  <article
                    key={ord.id}
                    className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base sm:text-lg font-bold text-[var(--color-deep)]">
                            {ord.orderNumber}
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] text-[11px] font-semibold">
                            {ord.status}
                          </span>
                          {ord.returnRequest && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[11px] font-semibold">
                              {ord.returnRequest.type}: {ord.returnRequest.status}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                          Placed on{' '}
                          {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          · {ord.paymentMethod} ({ord.paymentStatus})
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-base font-bold text-[var(--color-accent)]">
                          {currency}
                          {ord.total.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {ord.items.length} {ord.items.length === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                    </div>

                    {ord.cancellationReason && (
                      <p className="text-xs text-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-2 rounded-xl">
                        Cancellation reason: {ord.cancellationReason}
                      </p>
                    )}

                    {ord.returnRequest && (
                      <div className="text-xs text-[var(--color-deep)] bg-[var(--color-bg)] px-3.5 py-2.5 rounded-xl space-y-1">
                        <p>
                          <strong>{ord.returnRequest.type}</strong> ({ord.returnRequest.status}) —
                          Reason: {ord.returnRequest.reason}
                        </p>
                        {ord.returnRequest.adminNote && (
                          <p className="text-[var(--color-deep-muted)]">
                            Store Note: {ord.returnRequest.adminNote}
                          </p>
                        )}
                        {ord.returnRequest.reversePickupAwb && (
                          <p className="text-[var(--color-deep-muted)]">
                            Reverse Pickup: {ord.returnRequest.reversePickupCourier} · AWB{' '}
                            {ord.returnRequest.reversePickupAwb} (Demo)
                          </p>
                        )}
                        {ord.returnRequest.refundAmount && (
                          <p className="font-semibold text-[var(--color-accent)]">
                            Refunded (Simulated): {currency}
                            {ord.returnRequest.refundAmount.toLocaleString('en-IN')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderNumber(expanded ? null : ord.orderNumber)
                        }
                        className="px-4 py-2 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-xs font-semibold hover:bg-[var(--color-bg)] transition cursor-pointer"
                      >
                        {expanded ? 'Hide details' : 'View details'}
                      </button>

                      <Link
                        to={`/track-order?order=${encodeURIComponent(ord.orderNumber)}`}
                        className="px-4 py-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)] text-xs font-semibold hover:border-[var(--color-primary)] transition"
                      >
                        Track order
                      </Link>

                      {canCancelOrder(ord) && (
                        <button
                          type="button"
                          onClick={() => openRequestModal(ord, 'cancel')}
                          className="px-4 py-2 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-semibold hover:bg-[var(--color-accent-soft)] transition cursor-pointer"
                        >
                          Request Cancellation
                        </button>
                      )}

                      {canReturnOrExchange(ord) && (
                        <button
                          type="button"
                          onClick={() => openRequestModal(ord, 'return')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--color-primary)] text-[var(--color-deep)] text-xs font-semibold hover:bg-[var(--color-primary-soft)] transition cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Request Return / Exchange</span>
                        </button>
                      )}
                    </div>

                    {/* Expanded Order Detail View */}
                    {expanded && (
                      <div className="pt-4 border-t border-[var(--color-border)] space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="rounded-xl bg-[var(--color-bg)] p-3.5 space-y-1">
                            <p className="font-semibold text-[var(--color-deep)]">
                              Delivery Address
                            </p>
                            <p className="text-[var(--color-deep-muted)]">
                              {ord.shippingAddress.formatted}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[var(--color-bg)] p-3.5 space-y-1">
                            <p className="font-semibold text-[var(--color-deep)]">
                              Courier &amp; Totals (Demo)
                            </p>
                            <p className="text-[var(--color-deep-muted)]">
                              {ord.tracking.courierName} · AWB: {ord.tracking.awbNumber}
                            </p>
                            <p className="text-[var(--color-deep-muted)]">
                              Subtotal: {currency}
                              {ord.subtotal.toLocaleString('en-IN')} · Discount: {currency}
                              {ord.discount.toLocaleString('en-IN')} · Shipping: {currency}
                              {ord.shippingCharge.toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>

                        <div className="divide-y divide-[var(--color-border)]">
                          {ord.items.map((item) => (
                            <div
                              key={item.variantSku}
                              className="py-2.5 flex items-center gap-3 text-xs"
                            >
                              <img
                                src={item.image}
                                alt={item.name}
                                className="w-12 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-[var(--color-deep)]">
                                  {item.name}
                                </p>
                                <p className="text-[var(--color-deep-muted)]">
                                  {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} ·
                                  Qty {item.quantity}
                                </p>
                              </div>
                              <p className="font-bold text-[var(--color-deep)]">
                                {currency}
                                {item.lineTotal.toLocaleString('en-IN')}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: SAVED ADDRESSES */}
        {activeTab === 'addresses' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Saved Delivery Addresses
              </h2>
              <button
                type="button"
                onClick={openNewAddressForm}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Address</span>
              </button>
            </div>

            {addressFormOpen && (
              <form
                onSubmit={(e) => void handleSaveAddress(e)}
                className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4"
              >
                <h3 className="font-display text-xl font-semibold text-[var(--color-deep)]">
                  {addressForm.id ? 'Edit Address' : 'New Address'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="addr-label"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Address Label
                    </label>
                    <select
                      id="addr-label"
                      value={addressForm.label}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, label: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    >
                      <option value="Home">Home</option>
                      <option value="Work">Work</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="addr-fullname"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="addr-fullname"
                      type="text"
                      value={addressForm.fullName}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-mobile"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="addr-mobile"
                      type="tel"
                      maxLength={10}
                      value={addressForm.mobile}
                      onChange={(e) =>
                        setAddressForm((p) => ({
                          ...p,
                          mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-house"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      House / Flat No. *
                    </label>
                    <input
                      id="addr-house"
                      type="text"
                      value={addressForm.houseFlat}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, houseFlat: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-street"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Street &amp; Area *
                    </label>
                    <input
                      id="addr-street"
                      type="text"
                      value={addressForm.streetArea}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, streetArea: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-landmark"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Landmark
                    </label>
                    <input
                      id="addr-landmark"
                      type="text"
                      value={addressForm.landmark}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, landmark: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-city"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      City *
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      value={addressForm.city}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, city: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-district"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      District *
                    </label>
                    <input
                      id="addr-district"
                      type="text"
                      value={addressForm.district}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, district: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-state"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      State *
                    </label>
                    <select
                      id="addr-state"
                      value={addressForm.state}
                      onChange={(e) =>
                        setAddressForm((p) => ({ ...p, state: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    >
                      <option value="">Select state / UT</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="addr-pin"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      PIN Code *
                    </label>
                    <input
                      id="addr-pin"
                      type="text"
                      maxLength={6}
                      value={addressForm.pinCode}
                      onChange={(e) =>
                        setAddressForm((p) => ({
                          ...p,
                          pinCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="addr-country"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Country
                    </label>
                    <input
                      id="addr-country"
                      type="text"
                      value={addressForm.country}
                      readOnly
                      className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep-muted)]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-deep)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addressForm.isDefault}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, isDefault: e.target.checked }))
                    }
                    className="accent-[var(--color-primary)]"
                  />
                  <span>Set as default delivery address</span>
                </label>

                {addressError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {addressError}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Save Address
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddressFormOpen(false)}
                    className="px-5 py-2.5 rounded-full border border-[var(--color-border)] text-xs sm:text-sm font-semibold text-[var(--color-deep)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {customer.addresses.length === 0 ? (
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-deep-muted)]">
                No saved addresses yet. Add one for faster checkout.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customer.addresses.map((addr) => (
                  <article
                    key={addr.id ?? addr.formatted}
                    className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-deep)]">
                          {addr.label ?? 'Address'}
                        </span>
                        {addr.isDefault && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-semibold text-[var(--color-deep)]">
                            <CheckCircle2 className="w-3 h-3 text-[var(--color-primary)]" />
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[var(--color-deep)]">
                        {addr.fullName}
                      </p>
                      <p className="text-xs text-[var(--color-deep-muted)] leading-relaxed">
                        {addr.formatted}
                      </p>
                      <p className="text-xs text-[var(--color-deep-muted)]">
                        Mobile: {addr.mobile}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--color-border)]">
                      <button
                        type="button"
                        onClick={() => openEditAddressForm(addr)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefaultAddress(addr)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                        >
                          <Star className="w-3 h-3" />
                          <span>Set Default</span>
                        </button>
                      )}

                      {addr.id && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteAddress(addr.id!)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PROFILE & PASSWORD */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-4xl">
            <form
              onSubmit={(e) => void handleUpdateProfile(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4"
            >
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Account Profile
              </h2>
              <div>
                <label
                  htmlFor="prof-name"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                />
              </div>
              <div>
                <label
                  htmlFor="prof-email"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="prof-email"
                  type="email"
                  value={customer.email}
                  disabled
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep-muted)] opacity-75"
                />
              </div>
              <div>
                <label
                  htmlFor="prof-mobile"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Mobile Number
                </label>
                <input
                  id="prof-mobile"
                  type="tel"
                  maxLength={10}
                  value={profileMobile}
                  onChange={(e) =>
                    setProfileMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                />
              </div>
              <p className="text-xs text-[var(--color-deep-muted)]">
                Member since{' '}
                {new Date(customer.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
              <button
                type="submit"
                disabled={profileSaving}
                className="px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
              >
                {profileSaving ? 'Saving…' : 'Save Profile'}
              </button>
            </form>

            <form
              onSubmit={(e) => void handleChangePassword(e)}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4"
            >
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Change Password
              </h2>
              <div>
                <label
                  htmlFor="prof-curr-pass"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Current Password
                </label>
                <input
                  id="prof-curr-pass"
                  type="password"
                  autoComplete="current-password"
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                />
              </div>
              <div>
                <label
                  htmlFor="prof-new-pass"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  New Password
                </label>
                <input
                  id="prof-new-pass"
                  type="password"
                  autoComplete="new-password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="8+ chars, with letter & number"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                />
              </div>
              <button
                type="submit"
                disabled={passwordSaving}
                className="px-6 py-2.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-60"
              >
                {passwordSaving ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Request Cancellation / Return / Exchange Modal */}
      {actionOrder && (
        <div
          className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Order Request Form"
          onClick={() => setActionOrder(null)}
        >
          <div
            className="max-w-md w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              {actionMode === 'cancel'
                ? `Cancel Order ${actionOrder.orderNumber}`
                : `Return / Exchange ${actionOrder.orderNumber}`}
            </h2>

            <form onSubmit={(e) => void handleSubmitOrderRequest(e)} className="space-y-4">
              {actionMode === 'return' && (
                <div>
                  <label
                    htmlFor="req-type"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Request Type
                  </label>
                  <select
                    id="req-type"
                    value={requestType}
                    onChange={(e) =>
                      setRequestType(
                        e.target.value as 'Return' | 'Size Exchange' | 'Product Exchange'
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                  >
                    <option value="Size Exchange">Size Exchange</option>
                    <option value="Product Exchange">Product Exchange</option>
                    <option value="Return">Return &amp; Refund</option>
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="req-reason"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                >
                  Reason *
                </label>
                <textarea
                  id="req-reason"
                  rows={3}
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder={
                    actionMode === 'cancel'
                      ? 'Why would you like to cancel this order?'
                      : 'Tell us the size or reason for return/exchange'
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                />
              </div>

              {actionMode === 'return' && (
                <div>
                  <label
                    htmlFor="req-notes"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Additional Notes (Optional)
                  </label>
                  <input
                    id="req-notes"
                    type="text"
                    value={requestNotes}
                    onChange={(e) => setRequestNotes(e.target.value)}
                    placeholder="e.g. Need size L instead of M"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)]"
                  />
                </div>
              )}

              {requestError && (
                <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                  {requestError}
                </p>
              )}

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setActionOrder(null)}
                  className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
