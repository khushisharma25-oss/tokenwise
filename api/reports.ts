import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReportsHandlerFromEnv } from '../server/handlers/reportsHandler';
import { dispatchNodeRequest } from '../server/lib/httpAdapter';

const MAX_REPORT_BODY_BYTES = 64 * 1024; // 64 KB

/**
 * Serverless endpoint: GET /api/reports?id=<uuid> & POST /api/reports
 */
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const queryId = url.searchParams.get('id') ?? undefined;

  const reportsHandler = createReportsHandlerFromEnv({
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  });

  await dispatchNodeRequest(
    req,
    res,
    (normalizedReq) => reportsHandler(normalizedReq, queryId),
    MAX_REPORT_BODY_BYTES
  );
}
