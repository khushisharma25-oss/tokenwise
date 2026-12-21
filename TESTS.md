# TokenWise Test Report

## Summary

- **Test Runner**: Vitest v5.1.2 (`npm test` / `vitest run`)
- **Test Files**: **10 passed (10)**
- **Total Tests**: **61 passed (61)**
- **ESLint (`npm run lint`)**: Passed with **0 errors**
- **TypeScript & Production Build (`npm run build`)**: `tsc -b && vite build` completed successfully (**1,670 modules transformed**)

## Test Suites

1. `src/data/__tests__/llmPricing.test.ts` — 3 tests passed
2. `src/utils/__tests__/costCalculator.test.ts` — 14 tests passed
3. `src/utils/__tests__/workloadHelpers.test.ts` — 10 tests passed
4. `src/utils/__tests__/comparatorHelpers.test.ts` — 4 tests passed
5. `src/utils/__tests__/routingEngine.test.ts` — 7 tests passed
6. `src/utils/__tests__/leadValidation.test.tsx` — 4 tests passed
7. `src/components/__tests__/analyzerRender.test.tsx` — 4 tests passed
8. `server/__tests__/llmBudget.test.ts` — 4 tests passed
9. `server/__tests__/leadsHandler.test.ts` — 6 tests passed
10. `server/__tests__/reportsHandler.test.ts` — 5 tests passed

## Unverified Live Integrations

- Live Resend email delivery and live Supabase `shared_reports` persistence were not verified against external production services in this environment.
