
create table if not exists public.shared_reports (
  id uuid primary key default gen_random_uuid(),
  report_data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.shared_reports enable row level security;
