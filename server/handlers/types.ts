export interface NormalizedServerRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
  clientIp: string;
  rawBodyError?: 'INVALID_JSON' | 'PAYLOAD_TOO_LARGE';
}

export interface NormalizedServerResponse {
  status: number;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export function buildSecurityHeaders(
  requestHeaders: Record<string, string | string[] | undefined>,
  allowedOriginsEnv?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store',
  };

  const originHeader = requestHeaders['origin'] ?? requestHeaders['Origin'];
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!origin || !allowedOriginsEnv?.trim()) {
    return headers;
  }

  const allowedList = allowedOriginsEnv
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (allowedList.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Vary'] = 'Origin';
  }

  return headers;
}
