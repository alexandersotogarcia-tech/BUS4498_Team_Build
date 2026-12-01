-- Club Event Request Agent: database schema.
-- Run once in the Supabase SQL editor. All access goes through the edge function
-- (service role), so row level security is on with no public policies.

create table if not exists requests (
  id uuid primary key default gen_random_uuid(),
  club text not null,
  event_name text not null,
  event_date date not null,
  requester_email text not null,
  description text,
  stated_total numeric,
  budget jsonb not null default '[]',
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  role text not null check (role in ('agent', 'requester')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  recommendation text not null,
  flags jsonb not null default '[]',
  reason text,
  question text,
  model text,
  seconds numeric,
  cost_usd numeric,
  created_at timestamptz not null default now()
);

create table if not exists decisions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  decision text not null check (decision in ('approve', 'edit', 'reject')),
  note text,
  announcement text,
  posted boolean not null default false,
  created_at timestamptz not null default now()
);

-- Memory that lasts across sessions: one short note per past decision, by club.
create table if not exists club_memory (
  id uuid primary key default gen_random_uuid(),
  club text not null,
  note text not null,
  amount numeric,
  created_at timestamptz not null default now()
);

alter table requests enable row level security;
alter table messages enable row level security;
alter table reviews enable row level security;
alter table decisions enable row level security;
alter table club_memory enable row level security;
