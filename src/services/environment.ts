/**
 * Placeholder service configuration for TokenWise.
 * Stage 1 runs purely client-side without backend endpoints or API keys.
 */
export interface ClientEnvironmentStatus {
  mode: 'client-only';
  backendConnected: boolean;
}

export const CLIENT_ENVIRONMENT: ClientEnvironmentStatus = {
  mode: 'client-only',
  backendConnected: false,
};
