import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { submitContactEnquiry } from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

export const ContactPage: React.FC = () => {
  usePageMeta(
    'Contact Us',
    'Get in touch with Kids N Mom for sizing help, custom orders, or demo enquiries.'
  );

  const { settings, showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const whatsappDigits = (settings?.whatsappNumber ?? '910000000000').replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hi ${settings?.brandName ?? 'Kids N Mom'}! I have an enquiry from your website.`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mobile.replace(/\D/g, '').length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!subject.trim() || message.trim().length < 5) {
      setError('Please enter a subject and message.');
      return;
    }

    setSubmitting(true);
    await submitContactEnquiry({
      name: name.trim(),
      email: email.trim(),
      mobile: mobile.replace(/\D/g, ''),
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubmitting(false);
    setSubmitted(true);
    setName('');
    setEmail('');
    setMobile('');
    setSubject('');
    setMessage('');
    showToast('Enquiry saved locally (Demo)', 'success');
  };

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Contact Us' }]} />
      </div>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Contact Us
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Questions about maternity sizing, fabrics, or orders? Send us a demo enquiry below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Store Details */}
          <div className="lg:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Studio &amp; Support Details
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Placeholder details pulled from store settings (editable from Admin Settings in
              Phase 2).
            </p>

            <ul className="space-y-4 text-sm text-[var(--color-deep)]">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-1" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)]">
                    Studio Address
                  </p>
                  <p className="mt-0.5">{settings?.address}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-1" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)]">
                    Phone
                  </p>
                  <p className="mt-0.5">{settings?.contactPhone}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-1" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)]">
                    Email
                  </p>
                  <p className="mt-0.5 break-all">{settings?.contactEmail}</p>
                </div>
              </li>
            </ul>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3 px-5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp (Demo Link)</span>
            </a>
          </div>

          {/* Right: Enquiry Form */}
          <div className="lg:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-7">
            {submitted ? (
              <div className="text-center py-8 space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
                  Enquiry Submitted (Demo)
                </h2>
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] max-w-md mx-auto">
                  Thank you! Your message has been saved locally in the Enquiries store for the
                  upcoming Admin inbox.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  Send an Enquiry
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="cnt-name"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Your Name *
                    </label>
                    <input
                      id="cnt-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cnt-mobile"
                      className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="cnt-mobile"
                      type="tel"
                      maxLength={10}
                      value={mobile}
                      onChange={(e) =>
                        setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cnt-email"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Email Address *
                  </label>
                  <input
                    id="cnt-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cnt-subject"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Subject *
                  </label>
                  <input
                    id="cnt-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Sizing question, bulk order, or feedback"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cnt-message"
                    className="block text-xs font-semibold text-[var(--color-deep)] mb-1"
                  >
                    Message *
                  </label>
                  <textarea
                    id="cnt-message"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help you?"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting…' : 'Submit Enquiry'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
