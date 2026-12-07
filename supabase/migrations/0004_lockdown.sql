-- Lockdown: the anon key may only read, Realtime channels are private.
--
-- Before: every table had the policy "open" (using true, with check true), so anyone with the anon key
-- from the browser could change or delete swarms, drones and words, and every Realtime channel was public.
--
-- After:
--   * swarms, drones, words, drone_logs: anyone may read; writes go through the API routes with the
--     service_role key (server only, bypasses RLS). drone_logs also takes inserts from the game's host
--     screen and the admin (signed in, see below); the bridge uses the service_role key.
--   * Every browser signs in anonymously (Supabase Auth). The host screen claims its game code (games),
--     a phone claims its player id in that game (game_players). Both only through the functions below.
--   * The admin is a signed-in user with app_metadata.admin_until in the future (set by /api/admin/session
--     after the PIN).
--   * Realtime: RLS on realtime.messages decides who may join (select) and send (insert) per channel.
--
-- Needs in the dashboard: Authentication > Sign In / Providers > "Allow anonymous sign-ins" on.
-- After the new web version is deployed: Realtime > Settings > "Allow public access" off.
-- Running it twice changes nothing.

-- ---- Tables: read for everyone, no writes with the anon key ----

drop policy if exists "open" on swarms;
drop policy if exists "open" on drones;
drop policy if exists "open" on drone_logs;
drop policy if exists "open" on words;

drop policy if exists "read" on swarms;
drop policy if exists "read" on drones;
drop policy if exists "read" on drone_logs;
drop policy if exists "read" on words;

create policy "read" on swarms     for select to anon, authenticated using (true);
create policy "read" on drones     for select to anon, authenticated using (true);
create policy "read" on drone_logs for select to anon, authenticated using (true);
create policy "read" on words      for select to anon, authenticated using (true);

-- ---- Games and players: who hosts which code, which signed-in user is which player ----

create table if not exists games (
  code        text primary key check (char_length(code) between 4 and 12),
  host_id     uuid not null,                 -- auth.uid() of the host screen
  swarm_id    uuid,                          -- the swarm this game flies (no FK: mock swarms are not in the table)
  created_at  timestamptz not null default now(),
  claimed_at  timestamptz not null default now()  -- last claim_game (every host screen load): old games lose the swarm
);

create table if not exists game_players (
  code        text not null references games(code) on delete cascade,
  player_id   text not null check (char_length(player_id) between 1 and 64),  -- Player.id (localStorage)
  user_id     uuid not null,                 -- auth.uid() of the phone
  created_at  timestamptz not null default now(),
  primary key (code, player_id)
);

create index if not exists games_swarm_idx on games(swarm_id);

alter table games        enable row level security;
alter table game_players enable row level security;

-- Only your own rows: nobody can list the running game codes. Writes only through claim_game / join_game.
drop policy if exists "own" on games;
drop policy if exists "own" on game_players;
create policy "own" on games        for select to authenticated using (host_id = auth.uid());
create policy "own" on game_players for select to authenticated using (user_id = auth.uid());

-- ---- Helpers for the policies (security definer: they read games/game_players past RLS) ----

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when (auth.jwt() -> 'app_metadata' ->> 'admin_until') ~ '^\d{1,15}$'
      then (auth.jwt() -> 'app_metadata' ->> 'admin_until')::bigint > extract(epoch from now())
    else false
  end
$$;

create or replace function public.game_exists(game_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.games where code = game_code)
$$;

create or replace function public.is_game_host(game_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.games where code = game_code and host_id = auth.uid())
$$;

create or replace function public.owns_player(game_code text, player text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.game_players where code = game_code and player_id = player and user_id = auth.uid()
  )
$$;

create or replace function public.hosts_swarm(swarm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games
    where swarm_id::text = swarm and host_id = auth.uid() and claimed_at > now() - interval '12 hours'
  )
$$;

-- The host screen claims its code (again after a reload or a new game mode: then only the swarm changes).
-- False when the code belongs to another signed-in user.
create or replace function public.claim_game(game_code text, game_swarm_id uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner uuid;
begin
  if auth.uid() is null then return false; end if;
  insert into public.games (code, host_id, swarm_id) values (game_code, auth.uid(), game_swarm_id)
  on conflict (code) do nothing;
  select host_id into owner from public.games where code = game_code;
  if owner is distinct from auth.uid() then return false; end if;
  update public.games set swarm_id = game_swarm_id, claimed_at = now() where code = game_code;
  return true;
end $$;

-- A phone claims its player id in a game, before it joins its private channel.
-- False when the game does not exist or another user already claimed this player id.
create or replace function public.join_game(game_code text, player text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.game_exists(game_code) then return false; end if;
  insert into public.game_players (code, player_id, user_id) values (game_code, player, auth.uid())
  on conflict (code, player_id) do nothing;
  return public.owns_player(game_code, player);
end $$;

-- Who may join (write = false) or send (write = true) on a Realtime topic.
--   game:{code}                any signed-in user, if the game exists (the code is the key, like a quiz app)
--   game:{code}:host           join: only the host; send: anyone in the game (phones send over REST, without joining)
--   game:{code}:player:{id}    the phone that claimed {id}, and the host
--   swarm:{id}                 join: anyone (the public /sim watches); send: the admin or the host of a game on it
--   drone_logs:*               join only (postgres_changes on drone_logs)
-- The admin may join and send on every game and swarm channel.
create or replace function public.can_use_topic(topic text, write boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  kind  text := split_part(topic, ':', 1);
  code  text := split_part(topic, ':', 2);
  part  text := split_part(topic, ':', 3);
  extra text := split_part(topic, ':', 4);
begin
  if kind = 'game' then
    if code = '' then return false; end if;
    if public.is_admin() then return true; end if;
    if part = '' then
      return public.game_exists(code);
    elsif part = 'host' and extra = '' then
      return case when write then public.game_exists(code) else public.is_game_host(code) end;
    elsif part = 'player' and extra <> '' and split_part(topic, ':', 5) = '' then
      return public.is_game_host(code) or public.owns_player(code, extra);
    end if;
    return false;
  elsif kind = 'swarm' then
    if code = '' or part <> '' then return false; end if;
    return not write or public.is_admin() or public.hosts_swarm(code);
  elsif kind = 'drone_logs' then
    return not write;
  end if;
  return false;
end $$;

revoke execute on function public.is_admin()                       from public, anon;
revoke execute on function public.game_exists(text)                from public, anon;
revoke execute on function public.is_game_host(text)               from public, anon;
revoke execute on function public.owns_player(text, text)          from public, anon;
revoke execute on function public.hosts_swarm(text)                from public, anon;
revoke execute on function public.claim_game(text, uuid)           from public, anon;
revoke execute on function public.join_game(text, text)            from public, anon;
revoke execute on function public.can_use_topic(text, boolean)     from public, anon;

grant execute on function public.is_admin()                        to authenticated;
grant execute on function public.game_exists(text)                 to authenticated;
grant execute on function public.is_game_host(text)                to authenticated;
grant execute on function public.owns_player(text, text)           to authenticated;
grant execute on function public.hosts_swarm(text)                 to authenticated;
grant execute on function public.claim_game(text, uuid)            to authenticated;
grant execute on function public.join_game(text, text)             to authenticated;
grant execute on function public.can_use_topic(text, boolean)      to authenticated;

-- ---- drone_logs: the host screen of a game on the swarm and the admin write logs themselves ----

drop policy if exists "insert by host or admin" on drone_logs;
create policy "insert by host or admin" on drone_logs for insert to authenticated
  with check (public.is_admin() or public.hosts_swarm(swarm_id::text));

-- ---- Realtime: private channels ----

drop policy if exists "drone draw: join" on realtime.messages;
drop policy if exists "drone draw: send" on realtime.messages;

create policy "drone draw: join" on realtime.messages for select to authenticated
  using (public.can_use_topic(realtime.topic(), false));

create policy "drone draw: send" on realtime.messages for insert to authenticated
  with check (public.can_use_topic(realtime.topic(), true));
