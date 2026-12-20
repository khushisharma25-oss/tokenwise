import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createLeadsHandler } from '../handlers/leadsHandler';
import { createSlidingWindowRateLimiter } from '../lib/rateLimit';
import {
  escapeHtml,
  sanitizeReportUrl,
  validateAndSanitizeLead,
} from '../lib/validation';

function createMockSupabase(insertResult: {
  data: { id: string; created_at: string } | null;
  error: { code?: string; message?: string } | null;
}) {
  const single = vi.fn().mockResolvedValue(insertResult);
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  const from = vi.fn().mockReturnValue({ insert });
  return {
    client: { from } as unknown as SupabaseClient,
    spies: { from, insert, select, single },
  };
}

describe('Stage 5 server validation & leadsHandler', () => {
  it('sanitizes control chars, collapses whitespace, and rejects unsafe URLs', () => {
    const result = validateAndSanitizeLead({
      email: '  Dev@Example.COM\u0000  ',
      companyName: '  Acme\u0007   Labs  ',
      jobRole: '  Staff\t\nEngineer ',
      monthlyLlmSpendBand: '500_2500',
      reportUrl: 'https://tokenwise.app/analyze?step=1',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.email).toBe('dev@example.com');
      expect(result.data.companyName).toBe('Acme Labs');
      expect(result.data.jobRole).toBe('Staff Engineer');
      expect(result.data.monthlyLlmSpendBand).toBe('500_2500');
      expect(result.data.reportUrl).toBe('https://tokenwise.app/analyze?step=1');
    }

    expect(sanitizeReportUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeReportUrl('//evil.example/steal')).toBeNull();
    expect(sanitizeReportUrl('/analyze')).toBe('/analyze');
    expect(escapeHtml('<script>"test"&\'x\'</script>')).toBe(
      '&lt;script&gt;&quot;test&quot;&amp;&#39;x&#39;&lt;/script&gt;'
    );
  });

  it('returns 503 when server Supabase credentials are not configured', async () => {
    const handler = createLeadsHandler({
      supabaseAdmin: null,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: { email: 'user@example.com' },
    });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe('BACKEND_NOT_CONFIGURED');
  });

  it('saves valid lead and honestly reports emailStatus when Resend is unconfigured', async () => {
    const { client, spies } = createMockSupabase({
      data: { id: '11111111-1111-1111-1111-111111111111', created_at: '2026-12-20T00:00:00Z' },
      error: null,
    });

    const handler = createLeadsHandler({
      supabaseAdmin: client,
      resendConfig: {},
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '10.0.0.1',
      body: {
        email: 'Alice@Example.com',
        companyName: 'Example Corp',
        jobRole: 'VP Eng',
        monthlyLlmSpendBand: '10000_50000',
        reportUrl: 'https://tokenwise.app/analyze',
      },
    });

    expect(spies.insert).toHaveBeenCalledWith({
      email: 'alice@example.com',
      company_name: 'Example Corp',
      job_role: 'VP Eng',
      monthly_llm_spend_band: '10000_50000',
      report_url: 'https://tokenwise.app/analyze',
    });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.emailStatus).toBe('not_configured');
  });

  it('maps Postgres duplicate violation (23505) to 409 Conflict', async () => {
    const { client } = createMockSupabase({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });

    const handler = createLeadsHandler({
      supabaseAdmin: client,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '10.0.0.2',
      body: { email: 'dup@example.com' },
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DUPLICATE_LEAD');
  });

  it('masks internal database errors behind a generic 500 message', async () => {
    const { client } = createMockSupabase({
      data: null,
      error: { code: 'XX000', message: 'secret internal postgres stack detail' },
    });

    const handler = createLeadsHandler({
      supabaseAdmin: client,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 5, windowMs: 60_000 }),
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '10.0.0.3',
      body: { email: 'err@example.com' },
    });

    expect(res.status).toBe(500);
    expect(String(res.body.message)).not.toContain('secret internal');
  });

  it('enforces per-IP rate limiting and sets Retry-After header', async () => {
    const { client } = createMockSupabase({
      data: { id: '22222222-2222-2222-2222-222222222222', created_at: '2026-12-20T00:00:00Z' },
      error: null,
    });
    const limiter = createSlidingWindowRateLimiter({ maxRequests: 2, windowMs: 60_000 });
    const handler = createLeadsHandler({
      supabaseAdmin: client,
      rateLimiter: limiter,
      emailSender: async () => ({
        status: 'sent',
        messageId: 'email_123',
        message: 'Confirmation email sent.',
      }),
    });

    const req = {
      method: 'POST',
      headers: {},
      clientIp: '203.0.113.42',
      body: { email: 'user@example.com' },
    };

    const first = await handler(req);
    const second = await handler(req);
    const third = await handler(req);

    expect(first.status).toBe(201);
    expect(first.body.emailStatus).toBe('sent');
    expect(second.status).toBe(201);
    expect(third.status).toBe(429);
    expect(third.body.code).toBe('RATE_LIMITED');
    expect(Number(third.headers['Retry-After'])).toBeGreaterThan(0);
  });
});
