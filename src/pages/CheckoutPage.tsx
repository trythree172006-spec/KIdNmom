import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  MapPin,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { placeOrder } from '@/services';
import type { PaymentMethod } from '@/types/store';
import { INDIAN_STATES } from '@/utils/cartPricing';
import { usePageMeta } from '@/utils/usePageMeta';

interface CheckoutFormState {
  fullName: string;
  mobile: string;
  email: string;
  houseFlat: string;
  streetArea: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  country: string;
}

type FormErrors = Partial<Record<keyof CheckoutFormState, string>>;

const INITIAL_FORM: CheckoutFormState = {
  fullName: '',
  mobile: '',
  email: '',
  houseFlat: '',
  streetArea: '',
  landmark: '',
  city: '',
  district: '',
  state: '',
  pinCode: '',
  country: 'India',
};

export const CheckoutPage: React.FC = () => {
  usePageMeta('Demo Checkout', 'Simulated demo checkout with address details and payment preview.');
  const navigate = useNavigate();
  const {
    cart,
    quote,
    cartCount,
    cartSubtotal,
    customer,
    settings,
    appliedCouponCode,
    applyCoupon,
    removeCoupon,
    refreshStore,
    showToast,
  } = useStore();

  const [form, setForm] = useState<CheckoutFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [couponInput, setCouponInput] = useState(appliedCouponCode ?? '');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  useEffect(() => {
    setCouponInput(appliedCouponCode ?? '');
  }, [appliedCouponCode]);

  // Prefill customer & saved address if logged in
  useEffect(() => {
    if (!customer) return;
    const defaultAddr =
      customer.addresses.find((a) => a.isDefault) ?? customer.addresses[0] ?? null;

    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || defaultAddr?.fullName || customer.name || '',
      mobile: prev.mobile || defaultAddr?.mobile || customer.mobile || '',
      email: prev.email || customer.email || '',
      houseFlat: prev.houseFlat || defaultAddr?.houseFlat || '',
      streetArea: prev.streetArea || defaultAddr?.streetArea || '',
      landmark: prev.landmark || defaultAddr?.landmark || '',
      city: prev.city || defaultAddr?.city || '',
      district: prev.district || defaultAddr?.district || '',
      state: prev.state || defaultAddr?.state || '',
      pinCode: prev.pinCode || defaultAddr?.pinCode || '',
      country: defaultAddr?.country || 'India',
    }));

    if (defaultAddr?.id) {
      setSelectedAddressId(defaultAddr.id);
    }
  }, [customer]);

  const currency = settings?.currencySymbol ?? '₹';
  const offer = quote?.offer ?? null;
  const couponMessage = quote?.coupon?.message ?? null;
  const summary = {
    subtotal: quote?.subtotal ?? cartSubtotal,
    discount: quote?.discount ?? 0,
    shippingCharge: quote?.shippingCharge ?? 0,
    total: quote?.total ?? cartSubtotal,
  };

  const stockIssues = cart
    .map((item) => {
      if (item.issue === 'UNAVAILABLE' || item.issue === 'OUT_OF_STOCK') {
        return `${item.name} (${item.colour}, ${item.size}) is out of stock.`;
      }
      if (item.issue === 'EXCEEDS_STOCK') {
        return `${item.name} (${item.colour}, ${item.size}) only has ${item.availableStock} left.`;
      }
      return null;
    })
    .filter((msg): msg is string => Boolean(msg));

  const handleSelectSavedAddress = (addressId: string) => {
    setSelectedAddressId(addressId);
    setErrors({});
    if (addressId === 'new') {
      setForm((prev) => ({
        ...INITIAL_FORM,
        fullName: customer?.name ?? prev.fullName,
        mobile: customer?.mobile ?? prev.mobile,
        email: customer?.email ?? prev.email,
      }));
      return;
    }

    const match = customer?.addresses.find((a) => a.id === addressId);
    if (!match) return;
    setForm({
      fullName: match.fullName,
      mobile: match.mobile,
      email: customer?.email ?? '',
      houseFlat: match.houseFlat,
      streetArea: match.streetArea,
      landmark: match.landmark,
      city: match.city,
      district: match.district,
      state: match.state,
      pinCode: match.pinCode,
      country: match.country || 'India',
    });
  };

  const updateField = (key: keyof CheckoutFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    setSubmitError(null);
  };

  const validateForm = (): boolean => {
    const next: FormErrors = {};

    if (form.fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    const digitsMobile = form.mobile.replace(/\D/g, '');
    if (digitsMobile.length !== 10) {
      next.mobile = 'Enter a valid 10-digit mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!form.houseFlat.trim()) {
      next.houseFlat = 'House / flat number is required.';
    }
    if (!form.streetArea.trim()) {
      next.streetArea = 'Street and area are required.';
    }
    if (!form.city.trim()) {
      next.city = 'City / town is required.';
    }
    if (!form.district.trim()) {
      next.district = 'District is required.';
    }
    if (!form.state.trim()) {
      next.state = 'Please select a state.';
    }
    if (!/^\d{6}$/.test(form.pinCode.trim())) {
      next.pinCode = 'Enter a valid 6-digit Indian PIN code.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setCouponError(null);
    try {
      const msg = await applyCoupon(code);
      setCouponInput(code);
      showToast(msg, 'success');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    }
  };

  const executePlaceOrder = async () => {
    setPlacingOrder(true);
    setSubmitError(null);
    try {
      const created = await placeOrder({
        customer: {
          name: form.fullName.trim(),
          mobile: form.mobile.replace(/\D/g, ''),
          email: form.email.trim(),
        },
        shippingAddress: {
          fullName: form.fullName.trim(),
          mobile: form.mobile.replace(/\D/g, ''),
          houseFlat: form.houseFlat.trim(),
          streetArea: form.streetArea.trim(),
          landmark: form.landmark.trim(),
          city: form.city.trim(),
          district: form.district.trim(),
          state: form.state.trim(),
          pinCode: form.pinCode.trim(),
          country: form.country || 'India',
        },
        paymentMethod,
        couponCode: appliedCouponCode ?? undefined,
      });

      await refreshStore();
      navigate(`/order-confirmation/${encodeURIComponent(created.orderNumber)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to place order.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (stockIssues.length > 0) {
      setSubmitError(stockIssues[0]);
      return;
    }

    if (!validateForm()) {
      setSubmitError('Please fix the highlighted address and contact fields.');
      return;
    }

    void executePlaceOrder();
  };

  const paymentOptions: Array<{
    id: PaymentMethod;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    enabled: boolean;
  }> = [
    {
      id: 'UPI',
      label: 'UPI (GPay / PhonePe / BHIM)',
      subtitle: 'Order created with payment pending Razorpay verification',
      icon: <Smartphone className="w-4 h-4" />,
      enabled:
        settings?.paymentMethods?.upi ?? settings?.onlinePaymentsEnabled ?? true,
    },
    {
      id: 'Card',
      label: 'Credit / Debit Card',
      subtitle: 'Order created with payment pending Razorpay verification',
      icon: <CreditCard className="w-4 h-4" />,
      enabled:
        settings?.paymentMethods?.card ?? settings?.onlinePaymentsEnabled ?? true,
    },
    {
      id: 'Net Banking',
      label: 'Net Banking',
      subtitle: 'Order created with payment pending Razorpay verification',
      icon: <Building2 className="w-4 h-4" />,
      enabled:
        settings?.paymentMethods?.netBanking ?? settings?.onlinePaymentsEnabled ?? true,
    },
    {
      id: 'COD',
      label: 'Cash on Delivery (COD)',
      subtitle: 'Pay on delivery — created as pending store confirmation',
      icon: <Banknote className="w-4 h-4" />,
      enabled: settings?.paymentMethods?.cod ?? settings?.codEnabled ?? true,
    },
  ];

  useEffect(() => {
    const enabledList = paymentOptions.filter((o) => o.enabled);
    if (
      enabledList.length > 0 &&
      !enabledList.some((o) => o.id === paymentMethod)
    ) {
      setPaymentMethod(enabledList[0].id);
    }
  }, [settings]);

  if (cart.length === 0) {
    return (
      <div className="pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
          <Breadcrumb
            items={[
              { label: 'Home', to: '/' },
              { label: 'Shopping Bag', to: '/cart' },
              { label: 'Checkout' },
            ]}
          />
        </div>

        <section className="max-w-xl mx-auto px-4 py-12">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center space-y-4">
            <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)]">
              Your bag is empty
            </h1>
            <p className="text-sm text-[var(--color-deep-muted)]">
              Add items to your shopping bag before proceeding to checkout.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              Browse Shop
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb
          items={[
            { label: 'Home', to: '/' },
            { label: 'Shopping Bag', to: '/cart' },
            { label: 'Checkout' },
          ]}
        />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Demo Notice */}
        <div className="mb-6 rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[var(--color-deep)]">
          <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
          <div>
            <strong>Demo: no real payment is taken.</strong> Orders are simulated in localStorage
            with sample inventory reduction and order confirmation.
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
              Checkout
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-0.5">
              {customer
                ? `Signed in as ${customer.name} (${customer.email})`
                : 'Checking out as Guest'}
            </p>
          </div>

          <Link
            to="/cart"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Bag</span>
          </Link>
        </div>

        <form onSubmit={handleCheckoutSubmit} noValidate>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Customer Details, Address & Payment */}
            <div className="lg:col-span-7 space-y-6">
              {/* Saved Address Selector (if logged in with saved addresses) */}
              {customer && customer.addresses.length > 0 && (
                <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--color-primary)]" />
                    <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                      Saved Addresses
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {customer.addresses.map((addr) => {
                      const id = addr.id ?? addr.formatted;
                      const active = selectedAddressId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(id)}
                          className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                              : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-primary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-bold text-[var(--color-deep)] uppercase tracking-wide">
                              {addr.label ?? 'Saved Address'}
                            </span>
                            {addr.isDefault && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--color-card)] text-[var(--color-deep)]">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[var(--color-deep)]">
                            {addr.fullName}
                          </p>
                          <p className="text-[11px] text-[var(--color-deep-muted)] line-clamp-2 mt-0.5">
                            {addr.formatted}
                          </p>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleSelectSavedAddress('new')}
                      className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-center text-xs font-semibold ${
                        selectedAddressId === 'new'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          : 'border-dashed border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep-muted)] hover:border-[var(--color-primary)]'
                      }`}
                    >
                      + Enter a new delivery address
                    </button>
                  </div>
                </div>
              )}

              {/* Contact & Separate Shipping Address Fields */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  Contact &amp; Delivery Address
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="chk-fullname"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Full Name *
                    </label>
                    <input
                      id="chk-fullname"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="e.g. Ananya Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.fullName && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-mobile"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="chk-mobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={form.mobile}
                      onChange={(e) =>
                        updateField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.mobile && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.mobile}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-email"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Email Address *
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.email && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.email}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-house"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      House / Flat No. *
                    </label>
                    <input
                      id="chk-house"
                      type="text"
                      value={form.houseFlat}
                      onChange={(e) => updateField('houseFlat', e.target.value)}
                      placeholder="Flat 402, Blossom Heights"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.houseFlat && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.houseFlat}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-street"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Street &amp; Area *
                    </label>
                    <input
                      id="chk-street"
                      type="text"
                      value={form.streetArea}
                      onChange={(e) => updateField('streetArea', e.target.value)}
                      placeholder="12th Main Road, Indiranagar"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.streetArea && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.streetArea}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="chk-landmark"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Landmark (Optional)
                    </label>
                    <input
                      id="chk-landmark"
                      type="text"
                      value={form.landmark}
                      onChange={(e) => updateField('landmark', e.target.value)}
                      placeholder="Near Park / Opposite Metro Station"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="chk-city"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      City *
                    </label>
                    <input
                      id="chk-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      placeholder="Bengaluru"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.city && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.city}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-district"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      District *
                    </label>
                    <input
                      id="chk-district"
                      type="text"
                      value={form.district}
                      onChange={(e) => updateField('district', e.target.value)}
                      placeholder="Bengaluru Urban"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.district && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.district}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-state"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      State *
                    </label>
                    <select
                      id="chk-state"
                      value={form.state}
                      onChange={(e) => updateField('state', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    >
                      <option value="">Select state / UT</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {errors.state && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.state}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="chk-pincode"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      PIN Code *
                    </label>
                    <input
                      id="chk-pincode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={form.pinCode}
                      onChange={(e) =>
                        updateField('pinCode', e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="6-digit PIN (e.g. 560038)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    {errors.pinCode && (
                      <p className="text-xs text-[var(--color-accent)] mt-1">{errors.pinCode}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="chk-country"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                    >
                      Country
                    </label>
                    <input
                      id="chk-country"
                      type="text"
                      value={form.country}
                      readOnly
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep-muted)] cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                    Payment Method
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-semibold text-[var(--color-deep)]">
                    <Lock className="w-3 h-3" />
                    {paymentMethod === 'COD'
                      ? 'Pending store confirmation'
                      : 'Razorpay payment pending'}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {paymentOptions
                    .filter((opt) => opt.enabled)
                    .map((opt) => {
                      const active = paymentMethod === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-3 p-3.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                              : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-primary)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentMethod"
                            value={opt.id}
                            checked={active}
                            onChange={() => setPaymentMethod(opt.id)}
                            className="mt-1 accent-[var(--color-primary)]"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-deep)]">
                              {opt.icon}
                              <span>{opt.label}</span>
                            </div>
                            <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                              {opt.subtitle}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Right Column: Order Summary & Submit */}
            <aside className="lg:col-span-5 space-y-4">
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  Order Summary ({cartCount})
                </h2>

                {stockIssues.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[var(--color-accent-soft)] p-3.5 space-y-1.5 text-xs text-[var(--color-accent)] font-semibold"
                  >
                    {stockIssues.map((msg) => (
                      <p key={msg} className="flex items-start gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{msg}</span>
                      </p>
                    ))}
                    <Link to="/cart" className="inline-block underline mt-1">
                      Update quantities in Shopping Bag
                    </Link>
                  </div>
                )}

                <div className="divide-y divide-[var(--color-border)] max-h-72 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div key={item.id} className="py-3 first:pt-0 flex items-center gap-3">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-14 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} · Qty{' '}
                          {item.quantity}
                        </p>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[var(--color-deep)] shrink-0">
                        {currency}
                        {(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Inline Coupon Apply on Checkout */}
                <div className="pt-3 border-t border-[var(--color-border)] space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-deep)]">
                    <Tag className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    <span>Promo Code</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponError(null);
                      }}
                      placeholder="MOM10 / WELCOME200 / TWIN15"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-deep)] uppercase focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    <button
                      type="button"
                      onClick={(e) => void handleApplyCoupon(e)}
                      className="px-3.5 py-2 rounded-xl bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {couponMessage && appliedCouponCode && (
                    <div className="flex items-center justify-between text-xs text-[var(--color-deep)] bg-[var(--color-primary-soft)] px-3 py-1.5 rounded-lg">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                        {couponMessage}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void removeCoupon().then(() => {
                            setCouponInput('');
                            setCouponError(null);
                          });
                        }}
                        aria-label="Remove coupon"
                        className="cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {couponError && (
                    <p className="text-xs font-semibold text-[var(--color-accent)]">{couponError}</p>
                  )}
                </div>

                {/* Totals */}
                <div className="pt-3 border-t border-[var(--color-border)] space-y-2 text-sm">
                  <div className="flex items-center justify-between text-[var(--color-deep-muted)]">
                    <span>Subtotal</span>
                    <span className="font-medium text-[var(--color-deep)]">
                      {currency}
                      {summary.subtotal.toLocaleString('en-IN')}
                    </span>
                  </div>

                  {summary.discount > 0 && (
                    <div className="flex items-center justify-between text-[var(--color-deep)]">
                      <span>
                        {appliedCouponCode
                          ? `Discount (${appliedCouponCode})`
                          : `Offer Discount (${offer?.code ?? 'Auto'})`}
                      </span>
                      <span className="font-semibold text-[var(--color-accent)]">
                        − {currency}
                        {summary.discount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[var(--color-deep-muted)]">
                    <span>Shipping</span>
                    <span className="font-medium text-[var(--color-deep)]">
                      {summary.shippingCharge === 0
                        ? 'Free'
                        : `${currency}${summary.shippingCharge.toLocaleString('en-IN')}`}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-[var(--color-border)] flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[var(--color-deep)]">
                      Total Payable
                    </span>
                    <span className="text-2xl font-bold text-[var(--color-accent)]">
                      {currency}
                      {summary.total.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <p
                    role="alert"
                    className="px-3.5 py-2.5 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-semibold"
                  >
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={placingOrder || stockIssues.length > 0}
                  className="w-full py-3.5 px-6 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {placingOrder
                    ? 'Placing Demo Order…'
                    : paymentMethod === 'COD'
                    ? 'Place Order (COD Demo)'
                    : `Place Order (${paymentMethod} Demo)`}
                </button>
              </div>
            </aside>
          </div>
        </form>
      </section>
    </div>
  );
};
