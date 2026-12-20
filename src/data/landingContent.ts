import type {
  NavItem,
  OptimizationPillar,
  OptimizationStep,
  PreviewLever,
} from '../types';

export const NAV_ITEMS: NavItem[] = [
  { label: 'How It Works', to: '/#how-it-works', isAnchor: true },
  { label: 'Optimization Levers', to: '/#levers', isAnchor: true },
  { label: 'Analyzer', to: '/analyze' },
];

export const HOW_IT_WORKS_STEPS: OptimizationStep[] = [
  {
    stepNumber: '01',
    title: 'Profile Your Token & Traffic Footprint',
    description:
      'Break down average input prompts, system instructions, and completion lengths across your daily API traffic.',
    highlights: [
      'Separate static prefix tokens from dynamic user queries',
      'Identify bloated prompt instructions and redundant formatting',
    ],
  },
  {
    stepNumber: '02',
    title: 'Benchmark Model Capabilities vs. Cost',
    description:
      'Compare frontier reasoning models against balanced and fast-tier alternatives using real per-token rate cards.',
    highlights: [
      'Evaluate context window and output rate trade-offs',
      'Spot workloads over-provisioned on flagship models',
    ],
  },
  {
    stepNumber: '03',
    title: 'Design a Multi-Lever Savings Architecture',
    description:
      'Combine prompt caching, tiered model routing, and asynchronous batching without degrading output reliability.',
    highlights: [
      'Route routine classification & extraction to lightweight models',
      'Reserve flagship models strictly for high-complexity reasoning',
    ],
  },
];

export const OPTIMIZATION_PILLARS: OptimizationPillar[] = [
  {
    id: 'routing',
    title: 'Smart Model Tiering',
    description:
      'Classify incoming requests by complexity so straightforward tasks run on fast, low-cost models while critical queries hit flagship endpoints.',
    tag: 'Architecture',
  },
  {
    id: 'caching',
    title: 'Prompt Prefix Caching',
    description:
      'Structure recurring system prompts, tool definitions, and shared context blocks to take advantage of provider-level input cache discounts.',
    tag: 'Prompt Design',
  },
  {
    id: 'compression',
    title: 'Token Hygiene & Schema Compression',
    description:
      'Trim verbose instructions and switch to compact structured output schemas to reduce both input and output token consumption.',
    tag: 'Efficiency',
  },
  {
    id: 'batching',
    title: 'Asynchronous Batch Queues',
    description:
      'Separate non-realtime pipelines such as document extraction, summaries, and evaluations into scheduled batch workflows.',
    tag: 'Throughput',
  },
];

export const PREVIEW_LEVERS: PreviewLever[] = [
  { id: 'cache', label: 'Prefix Caching Eligibility', status: 'Pending input' },
  { id: 'tier', label: 'Complexity Tier Routing', status: 'Ready' },
  { id: 'batch', label: 'Async Batch Partitioning', status: 'Pending input' },
];
