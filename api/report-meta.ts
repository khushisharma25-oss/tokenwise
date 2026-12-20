import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isValidUuid } from '../server/handlers/reportsHandler';
import { createSupabaseAdminClient } from '../server/lib/supabaseAdmin';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}

function loadIndexHtml(): string {
  try {
    return readFileSync(join(process.cwd(), 'dist', 'index.html'), 'utf8');
  } catch {
    return `<!doctype html><html lang="en" class="dark"><head><meta charset="UTF-8" /><title>TokenWise — LLM Cost Optimizer</title></head><body><div id="root"></div></body></html>`;
  }
}

/**
 * Serves /report/:id with server-injected Open Graph & Twitter/X meta tags
 * so social crawlers (which do not execute JavaScript) receive dynamic metadata.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const id = url.searchParams.get('id') ?? '';
  const proto = (req.headers['x-forwarded-proto'] as string) ?? 'https';
  const host = req.headers.host ?? 'tokenwise.vercel.app';
  const origin = `${proto}://${host}`;

  let title = 'Shared LLM Cost Report | TokenWise';
  let description =
    'View a public TokenWise LLM cost optimization and model routing report.';
  const imageUrl = isValidUuid(id)
    ? `${origin}/api/og?id=${encodeURIComponent(id)}`
    : `${origin}/api/og`;
  const pageUrl = `${origin}/report/${encodeURIComponent(id)}`;

  if (isValidUuid(id)) {
    const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && serviceRoleKey) {
      const supabase = createSupabaseAdminClient({ supabaseUrl, serviceRoleKey });
      if (supabase) {
        const { data } = await supabase
          .from('shared_reports')
          .select('report_data')
          .eq('id', id)
          .maybeSingle();

        if (data?.report_data && typeof data.report_data === 'object') {
          const report = data.report_data as Record<string, unknown>;
          const reportTitle =
            typeof report.title === 'string' && report.title.trim()
              ? report.title.trim()
              : 'TokenWise LLM Cost Optimization Report';
          const savings =
            typeof report.estimatedMonthlySavingsUsd === 'number'
              ? report.estimatedMonthlySavingsUsd
              : 0;
          const percent =
            typeof report.savingsPercent === 'number' ? report.savingsPercent : 0;
          const workloads = Array.isArray(report.workloadLines)
            ? report.workloadLines.length
            : 0;

          title = `${reportTitle} — Save ${formatUsd(savings)}/mo | TokenWise`;
          description = `Projected ${Math.round(percent)}% monthly LLM cost reduction (${formatUsd(savings)}/mo savings) across ${workloads} workload(s).`;
        }
      }
    }
  }

  const metaTags = `
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`;

  let html = loadIndexHtml();
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${escapeHtml(description)}" />`
  );
  html = html.replace('</head>', `${metaTags}\n  </head>`);

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.end(html);
}
