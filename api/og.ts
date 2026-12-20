import type { IncomingMessage, ServerResponse } from 'node:http';
import { isValidUuid } from '../server/handlers/reportsHandler';
import { createSupabaseAdminClient } from '../server/lib/supabaseAdmin';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}

/**
 * Dynamic Open Graph preview image endpoint: GET /api/og?id=<uuid>
 * Returns an SVG social card displaying estimated monthly savings without exposing any private data.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const id = url.searchParams.get('id');

  let savingsLabel = 'Optimize LLM Spend';
  let subLabel = 'Deterministic token cost & routing analysis';
  let badgeLabel = 'TokenWise Cost Report';

  if (id && isValidUuid(id)) {
    const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabase =
      supabaseUrl && serviceRoleKey
        ? createSupabaseAdminClient({ supabaseUrl, serviceRoleKey })
        : null;
    if (supabase) {
      const { data } = await supabase
        .from('shared_reports')
        .select('report_data')
        .eq('id', id)
        .maybeSingle();

      if (data?.report_data && typeof data.report_data === 'object') {
        const report = data.report_data as Record<string, unknown>;
        const savings =
          typeof report.estimatedMonthlySavingsUsd === 'number'
            ? report.estimatedMonthlySavingsUsd
            : 0;
        const percent =
          typeof report.savingsPercent === 'number' ? report.savingsPercent : 0;
        const total =
          typeof report.totalMonthlyCostUsd === 'number' ? report.totalMonthlyCostUsd : 0;

        savingsLabel =
          savings > 0
            ? `Save ${formatUsd(savings)}/mo (${Math.round(percent)}%)`
            : `Monthly Spend: ${formatUsd(total)}/mo`;
        subLabel = `Projected LLM cost optimization across your AI workloads`;
        badgeLabel = 'Verified TokenWise Snapshot';
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#060919"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="64" y="64" width="1072" height="502" rx="28" fill="#0b1124" stroke="#1e293b" stroke-width="2"/>
  <rect x="112" y="116" width="260" height="40" rx="20" fill="#1e1b4b" stroke="#4f46e5" stroke-width="1.5"/>
  <text x="242" y="142" text-anchor="middle" fill="#a5b4fc" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="600">${escapeXml(badgeLabel)}</text>
  <text x="112" y="260" fill="#ffffff" font-family="Inter, system-ui, sans-serif" font-size="64" font-weight="800">${escapeXml(savingsLabel)}</text>
  <text x="112" y="330" fill="#94a3b8" font-family="Inter, system-ui, sans-serif" font-size="28" font-weight="400">${escapeXml(subLabel)}</text>
  <rect x="112" y="420" width="976" height="6" rx="3" fill="url(#accent)"/>
  <text x="112" y="492" fill="#e2e8f0" font-family="Inter, system-ui, sans-serif" font-size="26" font-weight="700">TokenWise</text>
  <text x="260" y="492" fill="#64748b" font-family="Inter, system-ui, sans-serif" font-size="22">LLM Cost Optimizer &amp; Model Router</text>
</svg>`;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(svg);
}
