# TokenWise Unit Economics

## Measured vs. Estimated

- **Measured**:
  - Server-side AI intake spend is capped at **`$5.00/day`** (`LLM_DAILY_BUDGET_USD` in `server/lib/llmBudget.ts`), tracked in Supabase `llm_daily_usage`.
  - Static hosting and serverless execution run on Vercel's free/hobby tier during development.
  - Supabase and Resend operate within free-tier quotas during development.
- **Estimated / Assumptions (Not Measured in Production)**:
  - Customer acquisition cost (CAC), conversion rate from `/analyze` to lead submission, and average customer lifetime value (LTV) are not measured because TokenWise has not been launched to paying customers.
