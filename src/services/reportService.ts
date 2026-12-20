export interface SharedWorkloadLine {
  id?: string;
  label: string;
  modelName: string;
  provider?: string;
  requestsPerDay: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  monthlyCostUsd: number;
}

export interface SharedRecommendation {
  modelName: string;
  provider?: string;
  reason?: string;
  estimatedMonthlyCostUsd?: number;
}

export interface SharedReportData {
  title: string;
  summary?: string;
  totalMonthlyCostUsd: number;
  optimizedMonthlyCostUsd: number;
  estimatedMonthlySavingsUsd: number;
  savingsPercent: number;
  workloadLines: SharedWorkloadLine[];
  recommendations: SharedRecommendation[];
  generatedAt: string;
}

export interface CreateReportResponse {
  success: boolean;
  id?: string;
  sharePath?: string;
  report?: SharedReportData;
  code?: string;
  message?: string;
}

export interface FetchReportResponse {
  success: boolean;
  id?: string;
  createdAt?: string;
  report?: SharedReportData;
  code?: string;
  message?: string;
}

export async function createSharedReport(
  payload: SharedReportData
): Promise<CreateReportResponse> {
  const response = await fetch('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as CreateReportResponse;
  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Failed to create shareable report.');
  }
  return data;
}

export async function fetchSharedReport(id: string): Promise<FetchReportResponse> {
  const response = await fetch(`/api/reports?id=${encodeURIComponent(id)}`);
  const data = (await response.json()) as FetchReportResponse;

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Unable to load report.');
  }
  return data;
}
