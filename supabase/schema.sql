-- AM·PM Hoops (pickup basketball finder): database schema.
-- Run once in the Supabase SQL editor. All access goes through the edge function
-- (service role), so row level security is on with no public policies.

create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  host_name text not null,
  host_email text not null,
  court_name text not null,
  zip text not null,
  court_area text,
  lat numeric,
  lon numeric,
  game_date date not null,
  start_time text not null,
  duration_minutes int not null,
  format text not null,
  skill_level text not null,
  age_group text not null,
  max_players int not null,
  players_committed int not null default 1,
  fee numeric not null default 0,
  description text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  role text not null check (role in ('agent', 'host')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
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
  game_id uuid not null references games(id) on delete cascade,
  decision text not null check (decision in ('approve', 'edit', 'reject')),
  note text,
  announcement text,
  posted boolean not null default false,
  created_at timestamptz not null default now()
);

-- Players who joined a live game.
create table if not exists signups (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  player_name text not null,
  player_email text not null,
  skill_level text not null,
  created_at timestamptz not null default now(),
  unique (game_id, player_email)
);

-- Memory that lasts across sessions: one short note per past decision, by host email.
create table if not exists host_memory (
  id uuid primary key default gen_random_uuid(),
  host_email text not null,
  note text not null,
  created_at timestamptz not null default now()
);

alter table games enable row level security;
alter table messages enable row level security;
alter table reviews enable row level security;
alter table decisions enable row level security;
alter table signups enable row level security;
alter table host_memory enable row level security;
-- AM·PM Hoops: extra features (check-ins, ratings, waitlist). Safe to run more than once.
create table if not exists checkins (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  player_name text not null,
  player_email text not null,
  created_at timestamptz not null default now(),
  unique (game_id, player_email)
);
create table if not exists ratings (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  player_email text not null,
  court_key text not null,
  stars int not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  unique (game_id, player_email)
);
create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  player_name text not null,
  player_email text not null,
  skill_level text not null,
  created_at timestamptz not null default now(),
  unique (game_id, player_email)
);
alter table checkins enable row level security;
alter table ratings enable row level security;
alter table waitlist enable row level security;

-- Sample ratings so the "Top court" badge shows in the demo (clearly fake emails).
insert into ratings (game_id, player_email, court_key, stars)
select g.id, 'sample' || n || '@example.com', lower(g.court_name) || '|' || g.zip, case when n = 4 then 4 else 5 end
from (select id, court_name, zip from games where court_name ilike 'Cal Poly Rec Center%' order by created_at limit 1) g
cross join generate_series(1, 4) n
on conflict do nothing;
