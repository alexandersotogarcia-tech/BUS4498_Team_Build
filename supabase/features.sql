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
