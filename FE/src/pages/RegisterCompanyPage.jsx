import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { registerCompanyRequest } from '../lib/api';

const STEP_LABELS = ['Company', 'Contact', 'Business', 'Technical'];

export default function RegisterCompanyPage() {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    website: '',
    size: '',
    industry: '',
    location: '',
    adminName: '',
    adminEmail: '',
    jobTitle: '',
    phone: '',
    adminPassword: '',
    numCustomers: '',
    revenueRange: '',
    numEmployees: '',
    businessOpportunity: '',
    keyProducts: '',
    techPartnerships: '',
    integrationType: '',
    productsToIntegrate: '',
    techContact: '',
    techStack: '',
    integrationRequirements: '',
  });

  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const validateCurrentStep = () => {
    setError('');
    if (step === 1) {
      if (!form.companyName.trim()) return setError('Please enter your Company Name.'), false;
      if (!form.website.trim()) return setError('Please enter your Company Website.'), false;
      if (!form.size) return setError('Please select your Company Size.'), false;
      if (!form.location.trim()) return setError('Please enter your Company Location.'), false;
    } else if (step === 2) {
      if (!form.adminName.trim()) return setError('Please enter your Name.'), false;
      if (!form.adminEmail.trim() || !form.adminEmail.includes('@')) {
        return setError('Please enter a valid Work Email.'), false;
      }
      if (!form.jobTitle.trim()) return setError('Please enter your Job Title / Role.'), false;
    } else if (step === 3) {
      if (!form.numCustomers.trim()) return setError('Please enter the Number of Customers.'), false;
      if (!form.keyProducts.trim()) return setError('Please enter your Key Products / Services.'), false;
    } else if (step === 4) {
      if (!form.integrationType) return setError('Please select an Integration Type.'), false;
      if (!form.productsToIntegrate.trim()) {
        return setError('Please enter the Product / Technology to integrate.'), false;
      }
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateCurrentStep()) return;
    if (step < 4) {
      setStep((s) => s + 1);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        companyName: form.companyName.trim(),
        adminName: form.adminName.trim(),
        adminEmail: form.adminEmail.trim(),
        adminPassword: form.adminPassword || 'admin123',
        website: form.website.trim(),
        size: form.size,
        industry: form.industry,
        location: form.location.trim(),
        jobTitle: form.jobTitle.trim(),
        phone: form.phone.trim(),
        numCustomers: form.numCustomers.trim(),
        revenueRange: form.revenueRange,
        numEmployees: form.numEmployees.trim(),
        businessOpportunity: form.businessOpportunity.trim(),
        keyProducts: form.keyProducts.trim(),
        techPartnerships: form.techPartnerships.trim(),
        integrationType: form.integrationType,
        productsToIntegrate: form.productsToIntegrate.trim(),
        techContact: form.techContact.trim(),
        techStack: form.techStack.trim(),
        integrationRequirements: form.integrationRequirements.trim(),
      };

      const result = await registerCompanyRequest(payload);
      if (result?.success && result?.pending) {
        setSubmitted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setError(result?.error || 'An error occurred while submitting your registration.');
      }
    } catch (ex) {
      setError(`Connection error: ${ex.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white transition';
  const labelCls = 'block text-[0.8125rem] font-medium text-[#111111] mb-1.5';

  const progressPct = ((step - 1) / 3) * 80;

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-[620px] bg-white border border-black/10 rounded-2xl px-8 py-9 shadow-xl">
        <div className="text-center mb-6">
          <Link to="/">
            <img src="/logo.png" alt="Logo" className="h-14 mx-auto mb-2 rounded-lg" />
          </Link>
          <h1 className="text-2xl font-extrabold text-[#111111] mb-1">Company Registration</h1>
          <p className="text-sm text-zinc-500">
            Set up your organization&apos;s dedicated on-call &amp; incident management workspace
          </p>
        </div>

        {submitted ? (
          <div className="text-center py-8 px-2">
            <div className="w-14 h-14 rounded-full bg-green-500/10 text-green-600 flex items-center justify-center mx-auto mb-5 text-3xl">
              ✓
            </div>
            <h2 className="text-xl font-bold text-[#111111] mb-3">Application Submitted</h2>
            <p className="text-sm text-zinc-600 mb-8 leading-relaxed max-w-[460px] mx-auto">
              Thank you for submitting your details. Our platform team will review your application
              and contact you via email shortly with access credentials.
            </p>
            <Link
              to="/login"
              className="inline-flex items-center rounded-full bg-[#111111] text-white px-8 py-3 text-sm font-medium hover:bg-zinc-800 transition"
            >
              Return to Login
            </Link>
          </div>
        ) : (
          <>
            <div className="flex justify-between items-center relative mb-8">
              <div className="absolute top-[15px] left-[10%] right-[10%] h-0.5 bg-black/5 z-0" />
              <div
                className="absolute top-[15px] left-[10%] h-0.5 bg-[#111111] z-10 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
              {STEP_LABELS.map((label, idx) => {
                const nodeStep = idx + 1;
                const isActive = nodeStep === step;
                const isCompleted = nodeStep < step;
                return (
                  <div key={label} className="relative z-20 flex flex-col items-center gap-1.5">
                    <div
                      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold transition ${
                        isCompleted
                          ? 'border-green-500 bg-green-500 text-white'
                          : isActive
                            ? 'border-[#111111] bg-[#111111] text-white ring-4 ring-black/5'
                            : 'border-black/15 bg-white text-zinc-500'
                      }`}
                    >
                      {isCompleted ? '✓' : nodeStep}
                    </div>
                    <span
                      className={`text-xs whitespace-nowrap ${
                        isActive ? 'font-bold text-[#111111]' : isCompleted ? 'font-semibold text-[#111111]' : 'font-semibold text-zinc-400'
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            {error && <div className="text-red-500 text-sm mb-4 text-center">{error}</div>}

            <div className="space-y-4">
              {step === 1 && (
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-[#111111]">1. Company Details</h3>
                  <div>
                    <label className={labelCls}>
                      Company Name<span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <input className={inputCls} value={form.companyName} onChange={setField('companyName')} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Company Website<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} value={form.website} onChange={setField('website')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Company Size<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <select className={inputCls} value={form.size} onChange={setField('size')}>
                        <option value="">Select Size</option>
                        <option value="1-10 employees">1-10 employees</option>
                        <option value="11-50 employees">11-50 employees</option>
                        <option value="51-200 employees">51-200 employees</option>
                        <option value="201-500 employees">201-500 employees</option>
                        <option value="501-1000 employees">501-1000 employees</option>
                        <option value="1000+ employees">1000+ employees</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Industry<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <select className={inputCls} value={form.industry} onChange={setField('industry')}>
                        <option value="">Select Industry</option>
                        <option value="Technology & SaaS">Technology &amp; SaaS</option>
                        <option value="Financial Services & FinTech">Financial Services &amp; FinTech</option>
                        <option value="Healthcare & Life Sciences">Healthcare &amp; Life Sciences</option>
                        <option value="E-Commerce & Retail">E-Commerce &amp; Retail</option>
                        <option value="Telecommunications">Telecommunications</option>
                        <option value="Media & Entertainment">Media &amp; Entertainment</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>
                        Company Location<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} value={form.location} onChange={setField('location')} />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-[#111111]">2. Contact Person</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Your Name<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} value={form.adminName} onChange={setField('adminName')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Your Email<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} type="email" value={form.adminEmail} onChange={setField('adminEmail')} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Job Title / Role<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} value={form.jobTitle} onChange={setField('jobTitle')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Phone Number<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <input className={inputCls} type="tel" value={form.phone} onChange={setField('phone')} />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>
                      Admin Password<span className="text-xs text-zinc-400 font-normal ml-1">(optional, defaults to admin123)</span>
                    </label>
                    <input
                      className={inputCls}
                      type="password"
                      placeholder="Set initial workspace admin password"
                      value={form.adminPassword}
                      onChange={setField('adminPassword')}
                    />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-[#111111]">3. Business Information</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Number of Customers<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input className={inputCls} value={form.numCustomers} onChange={setField('numCustomers')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Annual Revenue Range<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <select className={inputCls} value={form.revenueRange} onChange={setField('revenueRange')}>
                        <option value="">Select Range</option>
                        <option value="Pre-Revenue / Seed">Pre-Revenue / Seed</option>
                        <option value="Under $1M">Under $1M</option>
                        <option value="$1M - $10M">$1M - $10M</option>
                        <option value="$10M - $50M">$10M - $50M</option>
                        <option value="$50M+">$50M+</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Number of Employees<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <input className={inputCls} value={form.numEmployees} onChange={setField('numEmployees')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Expected Annual Opportunity<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <input className={inputCls} value={form.businessOpportunity} onChange={setField('businessOpportunity')} />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>
                      Key Products / Services<span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <input className={inputCls} value={form.keyProducts} onChange={setField('keyProducts')} />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Existing Technology Partnerships<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                    </label>
                    <input className={inputCls} value={form.techPartnerships} onChange={setField('techPartnerships')} />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-[#111111]">4. Technical Information</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Integration Type<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <select className={inputCls} value={form.integrationType} onChange={setField('integrationType')}>
                        <option value="">Select Type</option>
                        <option value="REST API & Webhooks">REST API &amp; Webhooks</option>
                        <option value="Bi-directional On-Call Sync">Bi-directional On-Call Sync</option>
                        <option value="Health Monitoring Probe">Health Monitoring Probe</option>
                        <option value="Full Incident Management Pipeline">Full Incident Management Pipeline</option>
                        <option value="Custom Integration">Custom Integration</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>
                        Product / Technology to Integrate<span className="text-red-500 ml-0.5">*</span>
                      </label>
                      <input
                        className={inputCls}
                        value={form.productsToIntegrate}
                        onChange={setField('productsToIntegrate')}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>
                        Technical Contact<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <input className={inputCls} value={form.techContact} onChange={setField('techContact')} />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Current Technology Stack<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                      </label>
                      <input className={inputCls} value={form.techStack} onChange={setField('techStack')} />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>
                      API / Integration Requirements<span className="text-xs text-zinc-400 font-normal ml-1">(optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={form.integrationRequirements}
                      onChange={setField('integrationRequirements')}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center mt-8 pt-5 border-t border-black/5">
              <div className="flex items-center gap-3">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setStep((s) => s - 1);
                    }}
                    className="rounded-full border border-black/15 px-4 py-2 text-sm font-medium text-[#111111] hover:bg-zinc-50 transition cursor-pointer"
                  >
                    &larr; Back
                  </button>
                )}
                <span className="text-xs text-zinc-500 font-semibold">Step {step} of 4</span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleNext}
                className="min-w-[140px] rounded-full bg-[#111111] text-white px-5 py-2.5 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
              >
                {step === 4 ? (submitting ? 'Submitting...' : 'Submit Application') : 'Next →'}
              </button>
            </div>

            <div className="mt-7 text-[0.8125rem] text-zinc-500 text-center">
              Already registered?{' '}
              <Link to="/login" className="text-[#111111] font-medium hover:underline">
                Log in here
              </Link>
              .
            </div>
          </>
        )}
      </div>
    </div>
  );
}
