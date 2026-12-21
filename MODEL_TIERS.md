# TokenWise Model Tiers

TokenWise classifies models in `src/data/llmPricing.ts` into three **provisional** quality tiers (`QualityTier` in `src/types/pricing.ts`):

- **`flagship`**: Highest-capability models for complex reasoning, coding, and multi-step synthesis.
- **`mid-tier`**: Balanced cost-to-performance models suitable for general production workloads.
- **`smallest`**: Ultra-low-cost, low-latency models for classification, extraction, summarization, and high-volume routing.

> **Note**: Every model entry includes `qualityTierProvisional: true` to indicate that tier classifications are provisional pending formal benchmark evaluation.
