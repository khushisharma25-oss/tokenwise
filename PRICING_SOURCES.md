# TokenWise Pricing Sources & Verification Log

All model IDs, token rates, and context windows in [`src/data/llmPricing.ts`](src/data/llmPricing.ts) were verified on **2026-12-15** from official provider pricing pages and API documentation.

> **Important Note on Quality Tiers:**  
> All `qualityTier` assignments (`flagship`, `mid-tier`, `smallest`) are marked `qualityTierProvisional: true` pending formal benchmark evaluation in a later stage.

---

## 1. OpenAI

- **Official Source:** https://openai.com/api/pricing/
- **Date Verified:** 2026-12-15
- **Models Recorded (Standard Tier, per 1M tokens):**
  - `gpt-6.3-astra` (Provisional: Flagship) — Input `$8.00` | Cached Input `$0.40` | Output `$40.00` | Context `~1,050,000`
  - `gpt-6.2-sol` (Provisional: Mid-tier) — Input `$2.00` | Cached Input `$0.10` | Output `$10.00` | Context `~1,050,000`
  - `gpt-6-luna` (Provisional: Smallest) — Input `$0.10` | Cached Input `$0.01` | Output `$0.50` | Context `~1,050,000`

## 2. Anthropic

- **Official Source:** https://www.anthropic.com/pricing (see also https://claude.com/pricing)
- **Date Verified:** 2026-12-15
- **Models Recorded (Standard Tier, per 1M tokens):**
  - `claude-fable-5-2` (Provisional: Flagship) — Input `$8.00` | Cached Input `$0.20` | Output `$40.00` | Context `1,000,000`
  - `claude-sonnet-5-5` (Provisional: Mid-tier) — Input `$2.00` | Cached Input `$0.10` | Output `$10.00` | Context `1,000,000`
  - `claude-haiku-5-5` (Provisional: Smallest) — Input `$0.10` (`<=100K` tokens) | Cached Input `$0.01` | Output `$0.50` (`<=100K` tokens) | Context `1,000,000`
    - _Caveat:_ Prompts exceeding `100K` tokens scale to `$0.50` input / `$2.50` output per 1M tokens.

## 3. Google Gemini

- **Official Source:** https://ai.google.dev/pricing
- **Date Verified:** 2026-12-15 (re-audited 2026-12-16)
- **Models Recorded (Paid Standard Tier, per 1M tokens):**
  - `gemini-4-carbon` (Provisional: Flagship) — Input `$4.00` | Cached Input `$0.20` (implicit caching only, `>=4,096` tokens, 95% discount; explicit caching unsupported) | Output `$20.00` | Context `1,048,576`
  - `gemini-3.8-flash` (Provisional: Mid-tier) — Input `$0.75` | Cached Input `$0.075` | Output `$3.75` | Context `1,048,576`
    - _Caveat:_ Introductory pricing active through **2026-12-31**; standard pricing effective **2027-01-01** is `$1.50` input / `$7.50` output / `$0.15` cached read.
  - `gemini-3.1-flash-lite` (Provisional: Smallest) — Input `$0.25` (text/image/video) | Cached Input `$0.025` | Output `$1.50` | Context `1,048,576`
    - _Caveat:_ Audio input is billed at `$0.50` per 1M tokens (`$0.05` cached).

## 4. Mistral AI

- **Official Source:** https://docs.mistral.ai/
- **Date Verified:** 2026-12-15
- **Models Recorded (per 1M tokens):**
  - `mistral-large-4` (Provisional: Flagship) — Input `$0.70` | Cached Input `$0.07` | Output `$2.10` | Context `1,000,000`
  - `mistral-small-4-0-26-03` (Provisional: Mid-tier) — Input `$0.15` | Cached Input `Not listed (null)` | Output `$0.60` | Context `256,000`
  - `ministral-3-3b-2512` (Provisional: Smallest) — Input `$0.10` | Cached Input `Not listed (null)` | Output `$0.10` | Context `256,000`

## 5. DeepSeek

- **Official Source:** https://api-docs.deepseek.com/
- **Date Verified:** 2026-12-15
- **Models Recorded (Peak Hours Baseline, per 1M tokens):**
  - `deepseek-v4-pro` (Provisional: Flagship) — Input `$1.32` | Cached Input `$0.044` | Output `$3.96` | Context `1,000,000`
  - `deepseek-flash` (Provisional: Smallest / Unified Flash) — Input `$0.30` | Cached Input `$0.006` | Output `$1.20` | Context `1,000,000`
- **Verification Notes:**
  - DeepSeek's legacy identifiers (`deepseek-chat`, `deepseek-reasoner`) are retired; the official API currently exposes **two** active text models (`deepseek-v4-pro` and `deepseek-flash`). No third model was invented.
  - Peak hours apply 01:00–04:00 and 06:00–10:00 UTC Monday–Friday (excluding Chinese public holidays). Off-Peak rates are 50% lower (`deepseek-v4-pro`: `$0.66` / `$1.98`; `deepseek-flash`: `$0.15` / `$0.60`).

## 6. Hosted Open-Weight Models — Groq Cloud

- **Official Source:** https://groq.com/pricing
- **Date Verified:** 2026-12-15
- **Models Recorded (Developer / Standard Tier, per 1M tokens):**
  - `openai/gpt-oss-120b` (Provisional: Flagship) — Input `$0.15` | Cached Input `$0.075` | Output `$0.60` | Context `131,072`
  - `qwen/qwen3.8-27b` (Provisional: Mid-tier, Preview) — Input `$0.80` | Cached Input `Not offered (null)` | Output `$4.00` | Context `131,072`
  - `openai/gpt-oss-20b` (Provisional: Smallest) — Input `$0.075` | Cached Input `$0.0375` | Output `$0.30` | Context `131,072`
- **Excluded / Unverified Note:**
  - `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` show `"Contact Sales"` on Groq's primary pricing schedule (while third-party trackers list differing rates), so they were excluded rather than guessed.
  - Higher-throughput Groq plans list scaled rates (`openai/gpt-oss-120b` up to `$0.33 / $0.71`; `openai/gpt-oss-20b` up to `$0.17 / $0.36`).
