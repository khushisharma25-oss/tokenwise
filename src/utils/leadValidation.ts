import type { LeadFieldErrors, LeadFormInput, MonthlySpendBand } from '../types/lead';

export const LEAD_MAX_LENGTHS = {
  email: 254,
  companyName: 120,
  jobRole: 120,
  reportUrl: 500,
} as const;

export const MONTHLY_SPEND_BAND_OPTIONS: ReadonlyArray<{
  value: MonthlySpendBand;
  label: string;
}> = [
  { value: 'under_500', label: 'Under $500 / month' },
  { value: '500_2500', label: '$500 – $2,500 / month' },
  { value: '2500_10000', label: '$2,500 – $10,000 / month' },
  { value: '10000_50000', label: '$10,000 – $50,000 / month' },
  { value: 'over_50000', label: 'Over $50,000 / month' },
  { value: 'not_sure', label: 'Not sure yet' },
];

const VALID_SPEND_BANDS = new Set<string>(MONTHLY_SPEND_BAND_OPTIONS.map((o) => o.value));

export const EMAIL_REGEX = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export function normalizeLeadEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidSpendBand(value: string): value is MonthlySpendBand {
  return VALID_SPEND_BANDS.has(value);
}

export function validateLeadForm(input: LeadFormInput): LeadFieldErrors {
  const errors: LeadFieldErrors = {};

  const email = normalizeLeadEmail(input.email);
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (email.length > LEAD_MAX_LENGTHS.email) {
    errors.email = `Email address must be ${LEAD_MAX_LENGTHS.email} characters or fewer.`;
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address (for example, name@company.com).';
  }

  const companyName = input.companyName.trim();
  if (companyName.length > LEAD_MAX_LENGTHS.companyName) {
    errors.companyName = `Company name must be ${LEAD_MAX_LENGTHS.companyName} characters or fewer.`;
  }

  const jobRole = input.jobRole.trim();
  if (jobRole.length > LEAD_MAX_LENGTHS.jobRole) {
    errors.jobRole = `Job role must be ${LEAD_MAX_LENGTHS.jobRole} characters or fewer.`;
  }

  if (input.monthlyLlmSpendBand && !isValidSpendBand(input.monthlyLlmSpendBand)) {
    errors.monthlyLlmSpendBand = 'Please select a valid monthly spend band.';
  }

  return errors;
}

export function hasLeadValidationErrors(errors: LeadFieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
