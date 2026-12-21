# TokenWise Retrospective

## What Went Well

- **Shared Server Handlers**: Keeping business logic in `server/handlers/` allowed 61/61 automated tests to run cleanly in Vitest without needing a live Vercel runtime.
- **Deterministic Pricing & Calculations**: Separating `costCalculator.ts` and `routingEngine.ts` into pure TypeScript functions made unit testing fast and reliable.
- **Privacy by Design**: Stripping PII (`email`, `company`, `companyName`) in `reportsHandler.ts` ensures public `/report/:id` snapshots never leak lead data.

## What Could Be Improved

- **Vercel ESM Compatibility**: Using `"type": "module"` in `package.json` with extensionless relative imports in `api/*.ts` and `server/**/*.ts` causes `ERR_MODULE_NOT_FOUND` on Vercel Node runtime. Adding `.js` extensions earlier would have prevented production HTTP 500 errors.
- **Live Integration Verification**: Resend sender verification and live Supabase `shared_reports` E2E testing should be verified in a live deployed environment before final sign-off.
