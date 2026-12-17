-- Blackbucks: Datenbank für die Mini-Version (Login, Trainings, Häkchen und Kreuz)
-- Einmal ganz kopieren, in Supabase im «SQL Editor» einfügen, unten das Vereinspasswort ändern, «Run» drücken.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Tabellen ----------------------------------------------------------------------------
create table if not exists private.club (
  id boolean primary key default true check (id),
  salt text not null default gen_random_uuid()::text,
  hash text not null
);
create table if not exists private.tries (user_id uuid not null, at timestamptz not null default now());

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  number int check (number between 0 and 99),
  team text not null check (team in ('black', 'white')),
  role text not null default 'mitglied' check (role in ('mitglied', 'coach', 'admin', 'globaladmin')),
  created_at timestamptz not null default now()
);
create table if not exists public.trainings (
  id bigint generated always as identity primary key,
  team text not null check (team in ('black', 'white')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  place text not null,
  unique (team, starts_at)
);
create table if not exists public.votes (
  training_id bigint not null references public.trainings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  coming boolean not null,
  updated_at timestamptz not null default now(),
  primary key (training_id, user_id)
);

-- Wer darf was sehen: nur das eigene Team. Schreiben geht nur über die Funktionen weiter unten.
alter table private.club enable row level security;
alter table private.tries enable row level security;
alter table public.profiles enable row level security;
alter table public.trainings enable row level security;
alter table public.votes enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on public.profiles, public.trainings, public.votes from public, anon, authenticated;
grant select on public.profiles, public.trainings, public.votes to authenticated;

create or replace function private.my_team() returns text
language sql stable security definer set search_path = '' as
$$ select team from public.profiles where id = auth.uid() $$;

-- Anmeldeschluss: 12:00 am Trainingstag, Schweizer Zeit
create or replace function private.closes_at(starts timestamptz) returns timestamptz
language sql stable set search_path = '' as
$$ select (date_trunc('day', starts at time zone 'Europe/Zurich') + interval '12 hours') at time zone 'Europe/Zurich' $$;

drop policy if exists "eigenes Team" on public.profiles;
drop policy if exists "eigenes Team" on public.trainings;
drop policy if exists "eigenes Team" on public.votes;
create policy "eigenes Team" on public.profiles for select to authenticated using (team = (select private.my_team()));
create policy "eigenes Team" on public.trainings for select to authenticated using (team = (select private.my_team()));
create policy "eigenes Team" on public.votes for select to authenticated
  using (exists (select 1 from public.trainings t where t.id = training_id and t.team = (select private.my_team())));

-- Funktionen für die App -----------------------------------------------------------------
-- Beitreten mit dem Vereinspasswort. Höchstens 5 Fehlversuche pro Person und 30 insgesamt in einer Stunde.
create or replace function public.join_club(code text, my_name text, my_number int, my_team text) returns text
language plpgsql security definer set search_path = '' as $$
declare c private.club;
begin
  if auth.uid() is null then return 'kein_login'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then return 'ok'; end if;
  if (select count(*) >= 30 or count(*) filter (where user_id = auth.uid()) >= 5
      from private.tries where at > now() - interval '1 hour') then return 'zu_viele'; end if;
  select * into c from private.club;
  if c.hash is null or code is null or c.hash <> encode(sha256(convert_to(c.salt || trim(code), 'UTF8')), 'hex') then
    insert into private.tries (user_id) values (auth.uid());
    return 'falsch';
  end if;
  insert into public.profiles (id, name, number, team) values (auth.uid(), trim(my_name), my_number, my_team);
  return 'ok';
end $$;

create or replace function public.vote(training bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if is_coming is null then return 'nicht_gefunden'; end if;
  select * into t from public.trainings where id = training and team = private.my_team();
  if t.id is null then return 'nicht_gefunden'; end if;
  if now() >= private.closes_at(t.starts_at) then return 'zu_spaet'; end if;
  insert into public.votes (training_id, user_id, coming) values (training, auth.uid(), is_coming)
  on conflict (training_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;

-- Alles für die Startseite auf einmal. Läuft mit den Rechten der angemeldeten Person.
create or replace function public.overview() returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', (select row_to_json(p) from (select name, number, team, role from public.profiles where id = auth.uid()) p),
    'trainings', coalesce((select json_agg(x order by x.starts_at) from (
      select t.id, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open,
        (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
        (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'coming', v.coming) order by p.name), '[]')
           from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id) as people
      from public.trainings t where t.ends_at > now() order by t.starts_at limit 5) x), '[]'))
$$;

-- Konto mit allen Daten löschen
create or replace function public.delete_me() returns void
language sql security definer set search_path = '' as
$$ delete from private.tries where user_id = auth.uid(); delete from auth.users where id = auth.uid(); $$;

revoke all on function public.join_club(text, text, int, text), public.vote(bigint, boolean), public.overview(), public.delete_me(),
  private.my_team(), private.closes_at(timestamptz) from public, anon;
grant execute on function public.join_club(text, text, int, text), public.vote(bigint, boolean), public.overview(), public.delete_me(),
  private.my_team(), private.closes_at(timestamptz) to authenticated;

-- Testtrainings: die nächsten 8 Wochen, Dienstag und Donnerstag, 19:30 bis 21:00
insert into public.trainings (team, starts_at, ends_at, place)
select team, (d + time '19:30') at time zone 'Europe/Zurich', (d + time '21:00') at time zone 'Europe/Zurich', 'Sportplatz Neufeld'
from generate_series((now() at time zone 'Europe/Zurich')::date::timestamp, (now() at time zone 'Europe/Zurich')::date + interval '56 days', interval '1 day') d, unnest(array['black', 'white']) team
where extract(isodow from d) in (2, 4)
on conflict do nothing;

-- >>> HIER euer Vereinspasswort eintragen (zwischen den Anführungszeichen, mindestens 10 Zeichen) <<<
do $$
declare pw text := 'HIER-AENDERN';
begin
  if pw = 'HIER-AENDERN' or char_length(trim(pw)) < 10 then
    raise exception 'Bitte unten im Text zuerst euer Vereinspasswort eintragen (mindestens 10 Zeichen).';
  end if;
  insert into private.club (hash) values ('-') on conflict do nothing;
  update private.club set hash = encode(sha256(convert_to(salt || trim(pw), 'UTF8')), 'hex');
end $$;
