export type MonthlySpendBand =
  | 'under_500'
  | '500_2500'
  | '2500_10000'
  | '10000_50000'
  | 'over_50000'
  | 'not_sure';

export type LeadEmailStatus = 'sent' | 'not_configured' | 'failed';

export interface LeadFormInput {
  email: string;
  companyName: string;
  jobRole: string;
  monthlyLlmSpendBand: MonthlySpendBand | '';
}

export interface LeadSubmissionPayload {
  email: string;
  companyName?: string | null;
  jobRole?: string | null;
  monthlyLlmSpendBand?: MonthlySpendBand | null;
  reportUrl?: string | null;
}

export interface LeadFieldErrors {
  email?: string;
  companyName?: string;
  jobRole?: string;
  monthlyLlmSpendBand?: string;
}

export interface LeadSubmissionResult {
  success: true;
  leadId: string;
  createdAt: string;
  emailStatus: LeadEmailStatus;
  emailMessage: string;
}

export interface LeadSubmissionErrorResponse {
  success: false;
  code:
    | 'VALIDATION_ERROR'
    | 'DUPLICATE_LEAD'
    | 'RATE_LIMITED'
    | 'BACKEND_NOT_CONFIGURED'
    | 'DATABASE_ERROR'
    | 'METHOD_NOT_ALLOWED'
    | 'INVALID_JSON'
    | 'PAYLOAD_TOO_LARGE';
  message: string;
  fieldErrors?: LeadFieldErrors;
  retryAfterSeconds?: number;
}
