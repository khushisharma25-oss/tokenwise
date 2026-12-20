import type {
  LeadSubmissionErrorResponse,
  LeadSubmissionPayload,
  LeadSubmissionResult,
} from '../types/lead';

export class LeadSubmissionError extends Error {
  readonly code: LeadSubmissionErrorResponse['code'] | 'NETWORK_ERROR' | 'INVALID_RESPONSE';
  readonly status: number;
  readonly fieldErrors?: LeadSubmissionErrorResponse['fieldErrors'];
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    code: LeadSubmissionErrorResponse['code'] | 'NETWORK_ERROR' | 'INVALID_RESPONSE',
    status: number,
    options?: {
      fieldErrors?: LeadSubmissionErrorResponse['fieldErrors'];
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = 'LeadSubmissionError';
    this.code = code;
    this.status = status;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface LeadService {
  readonly endpointUrl: string;
  submitLead: (
    payload: LeadSubmissionPayload,
    signal?: AbortSignal
  ) => Promise<LeadSubmissionResult>;
}

const DEFAULT_LEAD_ENDPOINT = '/api/leads';

export function createLeadService(endpointUrl?: string): LeadService {
  const normalizedUrl = endpointUrl?.trim() || DEFAULT_LEAD_ENDPOINT;

  return {
    endpointUrl: normalizedUrl,
    async submitLead(
      payload: LeadSubmissionPayload,
      signal?: AbortSignal
    ): Promise<LeadSubmissionResult> {
      let response: Response;
      try {
        response = await fetch(normalizedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal,
        });
      } catch {
        throw new LeadSubmissionError(
          'Unable to reach the lead submission endpoint. Please check your connection and try again.',
          'NETWORK_ERROR',
          0
        );
      }

      let parsed: unknown;
      try {
        parsed = await response.json();
      } catch {
        throw new LeadSubmissionError(
          `Server returned an unexpected response (HTTP ${response.status}).`,
          'INVALID_RESPONSE',
          response.status
        );
      }

      if (!response.ok) {
        const err = (parsed ?? {}) as Partial<LeadSubmissionErrorResponse>;
        throw new LeadSubmissionError(
          typeof err.message === 'string' && err.message.trim()
            ? err.message
            : `Submission failed with status ${response.status}.`,
          err.code ?? 'DATABASE_ERROR',
          response.status,
          {
            fieldErrors: err.fieldErrors,
            retryAfterSeconds: err.retryAfterSeconds,
          }
        );
      }

      const data = (parsed ?? {}) as Partial<LeadSubmissionResult>;
      if (
        data.success !== true ||
        typeof data.leadId !== 'string' ||
        typeof data.emailStatus !== 'string'
      ) {
        throw new LeadSubmissionError(
          'Lead submission response did not match the expected format.',
          'INVALID_RESPONSE',
          response.status
        );
      }

      return {
        success: true,
        leadId: data.leadId,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
        emailStatus: data.emailStatus,
        emailMessage: typeof data.emailMessage === 'string' ? data.emailMessage : '',
      };
    },
  };
}

const configuredEndpoint =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_LEAD_SUBMIT_ENDPOINT
    : undefined;

export const leadService = createLeadService(configuredEndpoint);
