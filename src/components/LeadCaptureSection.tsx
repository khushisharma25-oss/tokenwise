import { type FormEvent, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Send,
  Wallet,
} from 'lucide-react';
import {
  leadService as defaultLeadService,
  LeadSubmissionError,
  type LeadService,
} from '../services/leadService';
import type {
  LeadFieldErrors,
  LeadFormInput,
  LeadSubmissionResult,
  MonthlySpendBand,
} from '../types/lead';
import {
  hasLeadValidationErrors,
  LEAD_MAX_LENGTHS,
  MONTHLY_SPEND_BAND_OPTIONS,
  normalizeLeadEmail,
  validateLeadForm,
} from '../utils/leadValidation';
import { Button } from './Button';

const SUBMITTED_EMAILS_STORAGE_KEY = 'tokenwise:submitted-lead-emails:v1';

interface LeadCaptureSectionProps {
  leadService?: LeadService;
  reportUrl?: string | null;
}

function readSubmittedEmails(): string[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(SUBMITTED_EMAILS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function persistSubmittedEmail(email: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const existing = new Set(readSubmittedEmails());
    existing.add(email);
    window.localStorage.setItem(
      SUBMITTED_EMAILS_STORAGE_KEY,
      JSON.stringify(Array.from(existing))
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const INITIAL_FORM: LeadFormInput = {
  email: '',
  companyName: '',
  jobRole: '',
  monthlyLlmSpendBand: '',
};

export function LeadCaptureSection({
  leadService = defaultLeadService,
  reportUrl,
}: LeadCaptureSectionProps) {
  const [form, setForm] = useState<LeadFormInput>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<LeadFieldErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<LeadSubmissionResult | null>(
    null
  );
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [knownSubmittedEmails, setKnownSubmittedEmails] = useState<string[]>(() =>
    readSubmittedEmails()
  );

  const normalizedEmail = normalizeLeadEmail(form.email);
  const isDuplicateLocal =
    normalizedEmail.length > 0 && knownSubmittedEmails.includes(normalizedEmail);

  const updateField = <K extends keyof LeadFormInput>(
    field: K,
    value: LeadFormInput[K]
  ) => {
    const nextForm = { ...form, [field]: value };
    setForm(nextForm);
    setSubmitError(null);

    if (touched[field]) {
      const nextErrors = validateLeadForm(nextForm);
      setFieldErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
    }
  };

  const handleBlur = (field: keyof LeadFormInput) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateLeadForm(form);
    setFieldErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setTouched({
      email: true,
      companyName: true,
      jobRole: true,
      monthlyLlmSpendBand: true,
    });
    setSubmitError(null);

    const validationErrors = validateLeadForm(form);
    setFieldErrors(validationErrors);
    if (hasLeadValidationErrors(validationErrors)) {
      return;
    }

    const emailKey = normalizeLeadEmail(form.email);
    if (knownSubmittedEmails.includes(emailKey)) {
      setSubmitError(
        'This email address has already submitted a request from this browser. Use a different email address or review your confirmation below.'
      );
      return;
    }

    const resolvedReportUrl =
      reportUrl !== undefined
        ? reportUrl
        : typeof window !== 'undefined'
          ? `${window.location.origin}/analyze`
          : null;

    setIsSubmitting(true);
    try {
      const result = await leadService.submitLead({
        email: emailKey,
        companyName: form.companyName.trim() || null,
        jobRole: form.jobRole.trim() || null,
        monthlyLlmSpendBand: form.monthlyLlmSpendBand || null,
        reportUrl: resolvedReportUrl,
      });

      persistSubmittedEmail(emailKey);
      setKnownSubmittedEmails((prev) =>
        prev.includes(emailKey) ? prev : [...prev, emailKey]
      );
      setSubmittedEmail(emailKey);
      setSubmittedResult(result);
      setForm(INITIAL_FORM);
      setFieldErrors({});
      setTouched({});
    } catch (error) {
      if (error instanceof LeadSubmissionError) {
        if (error.fieldErrors) {
          setFieldErrors(error.fieldErrors);
        }
        if (error.code === 'DUPLICATE_LEAD') {
          persistSubmittedEmail(emailKey);
          setKnownSubmittedEmails((prev) =>
            prev.includes(emailKey) ? prev : [...prev, emailKey]
          );
        }
        setSubmitError(error.message);
      } else {
        setSubmitError('An unexpected error occurred. Please try again in a moment.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitAnother = () => {
    setSubmittedResult(null);
    setSubmittedEmail(null);
    setSubmitError(null);
  };

  return (
    <section
      id="lead-capture"
      aria-labelledby="lead-capture-heading"
      className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0b1126]/85 p-5 shadow-xl sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-indigo-400 uppercase">
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Email Your Analysis</span>
          </div>
          <h2
            id="lead-capture-heading"
            className="mt-1 text-xl font-bold tracking-tight text-white"
          >
            Get your TokenWise cost optimization follow-up
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Leave your email to register your optimization request and receive a
            confirmation with a link back to the analyzer when email delivery is enabled.
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1 text-xs font-medium text-slate-300">
          <Lock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>RLS-protected · Server-validated</span>
        </div>
      </div>

      {submittedResult ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-white">
                Request saved successfully
              </h3>
              <p className="text-sm text-slate-200">
                We recorded your submission
                {submittedEmail ? (
                  <>
                    {' '}
                    for <span className="font-medium text-white">{submittedEmail}</span>
                  </>
                ) : null}
                . Reference ID:{' '}
                <code className="rounded bg-slate-900/80 px-1.5 py-0.5 font-mono text-xs text-emerald-300">
                  {submittedResult.leadId.slice(0, 8)}
                </code>
              </p>
            </div>
          </div>

          {submittedResult.emailStatus === 'sent' ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-400/25 bg-slate-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
              <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submittedResult.emailMessage}</span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Email not sent:</strong>{' '}
                {submittedResult.emailMessage ||
                  'Transactional email delivery is not configured or temporarily unavailable.'}
              </span>
            </div>
          )}

          <div className="pt-1">
            <Button variant="secondary" size="md" onClick={handleSubmitAnother}>
              Submit another email
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Email address (required) */}
            <div className="space-y-1.5">
              <label
                htmlFor="lead-email"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <Mail className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                <span>
                  Email address <span className="text-rose-400">*</span>
                </span>
              </label>
              <input
                id="lead-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={isSubmitting}
                maxLength={LEAD_MAX_LENGTHS.email}
                placeholder="alex@company.com"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                onBlur={() => handleBlur('email')}
                aria-invalid={Boolean(fieldErrors.email || isDuplicateLocal)}
                aria-describedby={
                  fieldErrors.email
                    ? 'lead-email-error'
                    : isDuplicateLocal
                      ? 'lead-email-duplicate'
                      : undefined
                }
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {fieldErrors.email ? (
                <p id="lead-email-error" className="text-xs text-rose-300">
                  {fieldErrors.email}
                </p>
              ) : isDuplicateLocal ? (
                <p id="lead-email-duplicate" className="text-xs text-amber-300">
                  This email has already been submitted from this browser.
                </p>
              ) : null}
            </div>

            {/* Company name (optional) */}
            <div className="space-y-1.5">
              <label
                htmlFor="lead-company"
                className="flex items-center justify-between text-xs font-semibold text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Building2
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  Company name
                </span>
                <span className="font-normal text-slate-500">Optional</span>
              </label>
              <input
                id="lead-company"
                name="companyName"
                type="text"
                autoComplete="organization"
                disabled={isSubmitting}
                maxLength={LEAD_MAX_LENGTHS.companyName}
                placeholder="Acme AI Labs"
                value={form.companyName}
                onChange={(e) => updateField('companyName', e.target.value)}
                onBlur={() => handleBlur('companyName')}
                aria-invalid={Boolean(fieldErrors.companyName)}
                aria-describedby={
                  fieldErrors.companyName ? 'lead-company-error' : undefined
                }
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {fieldErrors.companyName && (
                <p id="lead-company-error" className="text-xs text-rose-300">
                  {fieldErrors.companyName}
                </p>
              )}
            </div>

            {/* Job role (optional) */}
            <div className="space-y-1.5">
              <label
                htmlFor="lead-role"
                className="flex items-center justify-between text-xs font-semibold text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  Job role
                </span>
                <span className="font-normal text-slate-500">Optional</span>
              </label>
              <input
                id="lead-role"
                name="jobRole"
                type="text"
                autoComplete="organization-title"
                disabled={isSubmitting}
                maxLength={LEAD_MAX_LENGTHS.jobRole}
                placeholder="Engineering Manager"
                value={form.jobRole}
                onChange={(e) => updateField('jobRole', e.target.value)}
                onBlur={() => handleBlur('jobRole')}
                aria-invalid={Boolean(fieldErrors.jobRole)}
                aria-describedby={fieldErrors.jobRole ? 'lead-role-error' : undefined}
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {fieldErrors.jobRole && (
                <p id="lead-role-error" className="text-xs text-rose-300">
                  {fieldErrors.jobRole}
                </p>
              )}
            </div>

            {/* Monthly LLM spending band (optional) */}
            <div className="space-y-1.5">
              <label
                htmlFor="lead-spend-band"
                className="flex items-center justify-between text-xs font-semibold text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Monthly LLM spend band
                </span>
                <span className="font-normal text-slate-500">Optional</span>
              </label>
              <select
                id="lead-spend-band"
                name="monthlyLlmSpendBand"
                disabled={isSubmitting}
                value={form.monthlyLlmSpendBand}
                onChange={(e) =>
                  updateField(
                    'monthlyLlmSpendBand',
                    e.target.value as MonthlySpendBand | ''
                  )
                }
                onBlur={() => handleBlur('monthlyLlmSpendBand')}
                aria-invalid={Boolean(fieldErrors.monthlyLlmSpendBand)}
                aria-describedby={
                  fieldErrors.monthlyLlmSpendBand ? 'lead-spend-error' : undefined
                }
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Select estimated monthly spend…</option>
                {MONTHLY_SPEND_BAND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.monthlyLlmSpendBand && (
                <p id="lead-spend-error" className="text-xs text-rose-300">
                  {fieldErrors.monthlyLlmSpendBand}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-800/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              Your details are stored privately in Supabase with Row Level Security
              enabled. Visitors cannot read or modify other records.
            </p>
            <Button
              type="submit"
              size="md"
              disabled={isSubmitting || isDuplicateLocal}
              className="shrink-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Submitting…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Request Cost Follow-Up
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
