import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeadCaptureSection } from '../../components/LeadCaptureSection';
import {
  hasLeadValidationErrors,
  LEAD_MAX_LENGTHS,
  normalizeLeadEmail,
  validateLeadForm,
} from '../leadValidation';

describe('Stage 5 lead validation & UI rendering', () => {
  it('requires a valid email address and normalizes whitespace/case', () => {
    expect(normalizeLeadEmail('  User@Company.COM  ')).toBe('user@company.com');

    const empty = validateLeadForm({
      email: '   ',
      companyName: '',
      jobRole: '',
      monthlyLlmSpendBand: '',
    });
    expect(hasLeadValidationErrors(empty)).toBe(true);
    expect(empty.email).toBe('Email address is required.');

    const invalid = validateLeadForm({
      email: 'not-an-email',
      companyName: '',
      jobRole: '',
      monthlyLlmSpendBand: '',
    });
    expect(invalid.email).toContain('valid email');
  });

  it('enforces maximum input lengths and valid spend bands', () => {
    const tooLong = validateLeadForm({
      email: `${'a'.repeat(LEAD_MAX_LENGTHS.email)}@example.com`,
      companyName: 'x'.repeat(LEAD_MAX_LENGTHS.companyName + 1),
      jobRole: 'y'.repeat(LEAD_MAX_LENGTHS.jobRole + 1),
      monthlyLlmSpendBand: 'invalid_band' as never,
    });

    expect(tooLong.email).toContain(String(LEAD_MAX_LENGTHS.email));
    expect(tooLong.companyName).toContain(String(LEAD_MAX_LENGTHS.companyName));
    expect(tooLong.jobRole).toContain(String(LEAD_MAX_LENGTHS.jobRole));
    expect(tooLong.monthlyLlmSpendBand).toBeDefined();
  });

  it('accepts a valid submission with optional fields omitted or filled', () => {
    const minimal = validateLeadForm({
      email: 'engineer@tokenwise.dev',
      companyName: '',
      jobRole: '',
      monthlyLlmSpendBand: '',
    });
    expect(hasLeadValidationErrors(minimal)).toBe(false);

    const full = validateLeadForm({
      email: 'cto@acme.io',
      companyName: 'Acme AI',
      jobRole: 'CTO',
      monthlyLlmSpendBand: '2500_10000',
    });
    expect(hasLeadValidationErrors(full)).toBe(false);
  });

  it('renders LeadCaptureSection cleanly with all required fields', () => {
    const html = renderToStaticMarkup(<LeadCaptureSection />);
    expect(html).toContain('Get your TokenWise cost optimization follow-up');
    expect(html).toContain('Email address');
    expect(html).toContain('Company name');
    expect(html).toContain('Job role');
    expect(html).toContain('Monthly LLM spend band');
    expect(html).toContain('Request Cost Follow-Up');
  });
});
