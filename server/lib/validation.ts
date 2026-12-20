export const SERVER_LEAD_MAX_LENGTHS = {
  email: 254,
  companyName: 120,
  jobRole: 120,
  reportUrl: 500,
} as const;

export const SERVER_INTAKE_LIMITS = {
  minDescriptionLength: 10,
  maxDescriptionLength: 4000,
} as const;

export const ALLOWED_SPEND_BANDS = [
  'under_500',
  '500_2500',
  '2500_10000',
  '10000_50000',
  'over_50000',
  'not_sure',
] as const;

export type ServerMonthlySpendBand = (typeof ALLOWED_SPEND_BANDS)[number];

const ALLOWED_SPEND_BAND_SET = new Set<string>(ALLOWED_SPEND_BANDS);

// Practical RFC-compatible email check (matches Postgres constraint)
const EMAIL_REGEX = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

// Strip ASCII control chars (keeps single space when collapsed)
function stripControlChars(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u001F\u007F]/g, '');
}

/**
 * Sanitizes single-line user text (strips control chars, collapses whitespace, trims).
 */
export function sanitizeSingleLineText(value: string): string {
  return stripControlChars(value.replace(/\s+/g, ' ')).trim();
}

/**
 * Sanitizes multi-line user text (normalizes line endings, removes null/control chars except \n & \t).
 */
export function sanitizeMultiLineText(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

/**
 * Escapes HTML special characters for safe interpolation in transactional emails.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeReportUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = stripControlChars(raw).trim();
  if (!cleaned) {
    return null;
  }
  if (cleaned.length > SERVER_LEAD_MAX_LENGTHS.reportUrl) {
    return null;
  }

  // Allow safe relative paths like /analyze?... (disallow protocol-relative //evil.com)
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, SERVER_LEAD_MAX_LENGTHS.reportUrl);
    }
    return null;
  } catch {
    return null;
  }
}

export interface SanitizedLeadInput {
  email: string;
  companyName: string | null;
  jobRole: string | null;
  monthlyLlmSpendBand: ServerMonthlySpendBand | null;
  reportUrl: string | null;
}

export interface LeadServerFieldErrors {
  email?: string;
  companyName?: string;
  jobRole?: string;
  monthlyLlmSpendBand?: string;
}

export type LeadValidationResult =
  | { ok: true; data: SanitizedLeadInput }
  | { ok: false; fieldErrors: LeadServerFieldErrors; message: string };

export function validateAndSanitizeLead(payload: unknown): LeadValidationResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      ok: false,
      fieldErrors: { email: 'Email address is required.' },
      message: 'Request body must be a JSON object.',
    };
  }

  const record = payload as Record<string, unknown>;
  const fieldErrors: LeadServerFieldErrors = {};

  // Email (required)
  const rawEmail = typeof record.email === 'string' ? record.email : '';
  const email = stripControlChars(rawEmail).trim().toLowerCase();
  if (!email) {
    fieldErrors.email = 'Email address is required.';
  } else if (email.length > SERVER_LEAD_MAX_LENGTHS.email) {
    fieldErrors.email = `Email address must be ${SERVER_LEAD_MAX_LENGTHS.email} characters or fewer.`;
  } else if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Please provide a valid email address.';
  }

  // Company name (optional)
  let companyName: string | null = null;
  if (record.companyName !== undefined && record.companyName !== null) {
    if (typeof record.companyName !== 'string') {
      fieldErrors.companyName = 'Company name must be a text value.';
    } else {
      const cleaned = sanitizeSingleLineText(record.companyName);
      if (cleaned.length > SERVER_LEAD_MAX_LENGTHS.companyName) {
        fieldErrors.companyName = `Company name must be ${SERVER_LEAD_MAX_LENGTHS.companyName} characters or fewer.`;
      } else if (cleaned.length > 0) {
        companyName = cleaned;
      }
    }
  }

  // Job role (optional)
  let jobRole: string | null = null;
  if (record.jobRole !== undefined && record.jobRole !== null) {
    if (typeof record.jobRole !== 'string') {
      fieldErrors.jobRole = 'Job role must be a text value.';
    } else {
      const cleaned = sanitizeSingleLineText(record.jobRole);
      if (cleaned.length > SERVER_LEAD_MAX_LENGTHS.jobRole) {
        fieldErrors.jobRole = `Job role must be ${SERVER_LEAD_MAX_LENGTHS.jobRole} characters or fewer.`;
      } else if (cleaned.length > 0) {
        jobRole = cleaned;
      }
    }
  }

  // Monthly LLM spend band (optional allow-list)
  let monthlyLlmSpendBand: ServerMonthlySpendBand | null = null;
  if (
    record.monthlyLlmSpendBand !== undefined &&
    record.monthlyLlmSpendBand !== null &&
    record.monthlyLlmSpendBand !== ''
  ) {
    if (typeof record.monthlyLlmSpendBand !== 'string') {
      fieldErrors.monthlyLlmSpendBand = 'Monthly spend band must be a valid option.';
    } else {
      const cleaned = stripControlChars(record.monthlyLlmSpendBand).trim();
      if (!ALLOWED_SPEND_BAND_SET.has(cleaned)) {
        fieldErrors.monthlyLlmSpendBand = 'Selected monthly spend band is not recognized.';
      } else {
        monthlyLlmSpendBand = cleaned as ServerMonthlySpendBand;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstError = Object.values(fieldErrors)[0] ?? 'Invalid lead submission.';
    return { ok: false, fieldErrors, message: firstError };
  }

  const reportUrl = sanitizeReportUrl(record.reportUrl);

  return {
    ok: true,
    data: {
      email,
      companyName,
      jobRole,
      monthlyLlmSpendBand,
      reportUrl,
    },
  };
}

export type IntakeDescriptionValidationResult =
  | { ok: true; description: string }
  | { ok: false; message: string };

export function validateAndSanitizeIntakeDescription(
  payload: unknown
): IntakeDescriptionValidationResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, message: 'Request body must be a JSON object.' };
  }

  const raw = (payload as Record<string, unknown>).description;
  if (typeof raw !== 'string') {
    return { ok: false, message: 'A workload description string is required.' };
  }

  const description = sanitizeMultiLineText(raw);
  if (description.length < SERVER_INTAKE_LIMITS.minDescriptionLength) {
    return {
      ok: false,
      message: `Please enter at least ${SERVER_INTAKE_LIMITS.minDescriptionLength} characters describing your workload.`,
    };
  }
  if (description.length > SERVER_INTAKE_LIMITS.maxDescriptionLength) {
    return {
      ok: false,
      message: `Workload description must be ${SERVER_INTAKE_LIMITS.maxDescriptionLength} characters or fewer.`,
    };
  }

  return { ok: true, description };
}
