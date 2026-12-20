import type {
  AIIntakeResponse,
  AIIntakeService,
  BudgetPreference,
  ExtractedWorkloadData,
} from '../types/intake';
import type { QualityTier } from '../types/pricing';

export type AIIntakeErrorCode =
  | 'NOT_CONNECTED'
  | 'INVALID_INPUT'
  | 'REQUEST_FAILED'
  | 'INVALID_RESPONSE';

export class AIIntakeError extends Error {
  readonly code: AIIntakeErrorCode;

  constructor(code: AIIntakeErrorCode, message: string) {
    super(message);
    this.name = 'AIIntakeError';
    this.code = code;
  }
}

const VALID_TIERS: readonly QualityTier[] = ['flagship', 'mid-tier', 'smallest'];
const VALID_BUDGETS: readonly BudgetPreference[] = [
  'cost-effective',
  'balanced',
  'performance-first',
];

export function isValidExtractedWorkloadData(
  payload: unknown
): payload is ExtractedWorkloadData {
  if (!payload || typeof payload !== 'object') {
    return false;
  }

  const record = payload as Record<string, unknown>;
  return (
    typeof record.workloadName === 'string' &&
    record.workloadName.trim().length > 0 &&
    typeof record.monthlyRequests === 'number' &&
    Number.isInteger(record.monthlyRequests) &&
    record.monthlyRequests >= 0 &&
    typeof record.inputTokensPerRequest === 'number' &&
    Number.isInteger(record.inputTokensPerRequest) &&
    record.inputTokensPerRequest >= 0 &&
    typeof record.outputTokensPerRequest === 'number' &&
    Number.isInteger(record.outputTokensPerRequest) &&
    record.outputTokensPerRequest >= 0 &&
    typeof record.preferredQualityTier === 'string' &&
    VALID_TIERS.includes(record.preferredQualityTier as QualityTier) &&
    typeof record.budgetPreference === 'string' &&
    VALID_BUDGETS.includes(record.budgetPreference as BudgetPreference)
  );
}

/**
 * Creates an AI intake service client behind an interface boundary.
 * No API keys are stored or exposed in the browser. When no backend endpoint is
 * configured, calls fail explicitly with NOT_CONNECTED rather than fabricating AI output.
 */
export function createAIIntakeService(endpointUrl?: string): AIIntakeService {
  const normalizedUrl = endpointUrl?.trim() ?? '';
  const isConnected = normalizedUrl.length > 0;

  return {
    isConnected,
    async analyzeWorkload(
      description: string,
      signal?: AbortSignal
    ): Promise<AIIntakeResponse> {
      const trimmed = description.trim();
      if (trimmed.length < 10) {
        throw new AIIntakeError(
          'INVALID_INPUT',
          'Please enter at least 10 characters describing your LLM workload.'
        );
      }

      if (!isConnected) {
        throw new AIIntakeError(
          'NOT_CONNECTED',
          'AI intake backend is not connected yet. Connect the backend endpoint before running automated extraction, or fill in the structured workload fields manually.'
        );
      }

      let response: Response;
      try {
        response = await fetch(normalizedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: trimmed }),
          signal,
        });
      } catch {
        throw new AIIntakeError(
          'REQUEST_FAILED',
          'Unable to reach the AI intake backend. Verify your connection and try again.'
        );
      }

      if (!response.ok) {
        throw new AIIntakeError(
          'REQUEST_FAILED',
          `AI intake request failed with status ${response.status}.`
        );
      }

      let parsed: unknown;
      try {
        parsed = await response.json();
      } catch {
        throw new AIIntakeError(
          'INVALID_RESPONSE',
          'AI intake backend returned malformed JSON.'
        );
      }

      const candidate =
        parsed &&
        typeof parsed === 'object' &&
        'extracted' in (parsed as Record<string, unknown>)
          ? (parsed as { extracted: unknown }).extracted
          : parsed;

      if (!isValidExtractedWorkloadData(candidate)) {
        throw new AIIntakeError(
          'INVALID_RESPONSE',
          'AI intake backend response did not match the expected workload schema.'
        );
      }

      return {
        extracted: candidate,
        source: 'backend-ai',
      };
    },
  };
}

const configuredEndpoint =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_AI_INTAKE_ENDPOINT as string | undefined)
    : undefined;

export const aiIntakeService = createAIIntakeService(configuredEndpoint);
