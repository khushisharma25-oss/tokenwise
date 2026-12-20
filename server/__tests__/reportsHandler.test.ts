import { describe, expect, it } from 'vitest';
import { createReportsHandler } from '../handlers/reportsHandler';
import { createSlidingWindowRateLimiter } from '../lib/rateLimit';

function createMockSupabase(initialRows: Record<string, unknown>[] = []) {
  const rows = [...initialRows];

  return {
    rows,
    from(table: string) {
      expect(table).toBe('shared_reports');
      return {
        insert(payload: { id: string; report_data: Record<string, unknown> }) {
          rows.push({
            id: payload.id,
            report_data: payload.report_data,
            created_at: '2026-12-20T00:00:00.000Z',
          });
          return Promise.resolve({ error: null });
        },
        select() {
          return {
            eq(_col: string, val: string) {
              return {
                maybeSingle() {
                  const found = rows.find((r) => r.id === val) ?? null;
                  return Promise.resolve({ data: found, error: null });
                },
              };
            },
          };
        },
      };
    },
  };
}

describe('reportsHandler', () => {
  it('creates a public report snapshot and returns a UUID sharePath', async () => {
    const supabase = createMockSupabase();
    const handler = createReportsHandler({
      supabase: supabase as never,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
    });

    const res = await handler({
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: {
        title: 'Q4 AI Cost Report',
        totalMonthlyCostUsd: 1200,
        optimizedMonthlyCostUsd: 780,
        estimatedMonthlySavingsUsd: 420,
        savingsPercent: 35,
        workloadLines: [
          {
            label: 'Support Bot',
            modelName: 'GPT-4o',
            requestsPerDay: 5000,
            avgInputTokens: 400,
            avgOutputTokens: 200,
            monthlyCostUsd: 1200,
          },
        ],
        recommendations: [{ modelName: 'GPT-4o mini', provider: 'OpenAI' }],
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.id).toBe('string');
    expect(res.body.sharePath).toBe(`/report/${res.body.id}`);
    expect(supabase.rows).toHaveLength(1);
  });

  it('retrieves an existing public report by UUID', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const supabase = createMockSupabase([
      {
        id,
        created_at: '2026-12-20T10:00:00.000Z',
        report_data: {
          title: 'Saved Report',
          totalMonthlyCostUsd: 500,
          optimizedMonthlyCostUsd: 300,
          estimatedMonthlySavingsUsd: 200,
          savingsPercent: 40,
          workloadLines: [
            {
              label: 'Summarizer',
              modelName: 'Claude Sonnet',
              requestsPerDay: 1000,
              avgInputTokens: 800,
              avgOutputTokens: 150,
              monthlyCostUsd: 500,
            },
          ],
          recommendations: [],
          generatedAt: '2026-12-20T10:00:00.000Z',
        },
      },
    ]);

    const handler = createReportsHandler({ supabase: supabase as never });
    const res = await handler(
      {
        method: 'GET',
        headers: {},
        clientIp: '127.0.0.1',
        body: undefined,
      },
      id
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.id).toBe(id);
    expect((res.body.report as Record<string, unknown>).title).toBe('Saved Report');
  });

  it('rejects invalid report IDs with 400', async () => {
    const supabase = createMockSupabase();
    const handler = createReportsHandler({ supabase: supabase as never });

    const res = await handler(
      {
        method: 'GET',
        headers: {},
        clientIp: '127.0.0.1',
        body: undefined,
      },
      'not-a-valid-uuid'
    );

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_REPORT_ID');
  });

  it('returns 404 when report ID does not exist', async () => {
    const supabase = createMockSupabase();
    const handler = createReportsHandler({ supabase: supabase as never });

    const res = await handler(
      {
        method: 'GET',
        headers: {},
        clientIp: '127.0.0.1',
        body: undefined,
      },
      '22222222-2222-4222-8222-222222222222'
    );

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('REPORT_NOT_FOUND');
  });

  it('strips private email and company fields from stored and returned reports', async () => {
    const supabase = createMockSupabase();
    const handler = createReportsHandler({
      supabase: supabase as never,
      rateLimiter: createSlidingWindowRateLimiter({ maxRequests: 10, windowMs: 60_000 }),
    });

    const createRes = await handler({
      method: 'POST',
      headers: {},
      clientIp: '127.0.0.1',
      body: {
        title: 'Privacy Check Report',
        email: 'secret@acme.com',
        company: 'Acme Corp',
        companyName: 'Acme Corp',
        totalMonthlyCostUsd: 100,
        workloadLines: [
          {
            label: 'Chat',
            modelName: 'GPT-4o',
            email: 'nested@acme.com',
            requestsPerDay: 100,
            avgInputTokens: 100,
            avgOutputTokens: 100,
            monthlyCostUsd: 100,
          },
        ],
      },
    });

    expect(createRes.status).toBe(201);
    const saved = supabase.rows[0].report_data as Record<string, unknown>;
    expect(saved.email).toBeUndefined();
    expect(saved.company).toBeUndefined();
    expect(saved.companyName).toBeUndefined();
    expect(JSON.stringify(saved)).not.toContain('secret@acme.com');
    expect(JSON.stringify(saved)).not.toContain('Acme Corp');
  });
});
