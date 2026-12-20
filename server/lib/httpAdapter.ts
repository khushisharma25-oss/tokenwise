import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  NormalizedServerRequest,
  NormalizedServerResponse,
} from '../handlers/types';
import { extractClientIp } from './rateLimit';

export interface ParsedBodyResult {
  body: unknown;
  rawBodyError?: 'INVALID_JSON' | 'PAYLOAD_TOO_LARGE';
}

export async function readJsonBodyWithLimit(
  req: IncomingMessage & { body?: unknown },
  maxBytes: number
): Promise<ParsedBodyResult> {
  // Handle serverless platforms (e.g. Vercel) that pre-parse req.body
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { body: null, rawBodyError: 'PAYLOAD_TOO_LARGE' };
      }
      if (!req.body.trim()) {
        return { body: null, rawBodyError: 'INVALID_JSON' };
      }
      try {
        return { body: JSON.parse(req.body) };
      } catch {
        return { body: null, rawBodyError: 'INVALID_JSON' };
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > maxBytes) {
        return { body: null, rawBodyError: 'PAYLOAD_TOO_LARGE' };
      }
      try {
        return { body: JSON.parse(req.body.toString('utf8')) };
      } catch {
        return { body: null, rawBodyError: 'INVALID_JSON' };
      }
    }
    return { body: req.body };
  }

  return await new Promise<ParsedBodyResult>((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (result: ParsedBodyResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        finish({ body: null, rawBodyError: 'PAYLOAD_TOO_LARGE' });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        finish({ body: null, rawBodyError: 'INVALID_JSON' });
        return;
      }
      try {
        finish({ body: JSON.parse(raw) });
      } catch {
        finish({ body: null, rawBodyError: 'INVALID_JSON' });
      }
    });

    req.on('error', () => {
      finish({ body: null, rawBodyError: 'INVALID_JSON' });
    });
  });
}

export async function dispatchNodeRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  handler: (normalized: NormalizedServerRequest) => Promise<NormalizedServerResponse>,
  maxBodyBytes: number
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase();
  const headers = req.headers as Record<string, string | string[] | undefined>;
  const clientIp = extractClientIp(headers, req.socket?.remoteAddress);

  const parsed =
    method === 'POST'
      ? await readJsonBodyWithLimit(req, maxBodyBytes)
      : { body: undefined };

  const result = await handler({
    method,
    headers,
    body: parsed.body,
    clientIp,
    rawBodyError: parsed.rawBodyError,
  });

  res.statusCode = result.status;
  for (const [key, value] of Object.entries(result.headers)) {
    res.setHeader(key, value);
  }

  if (result.status === 204) {
    res.end();
    return;
  }

  res.end(JSON.stringify(result.body));
}
