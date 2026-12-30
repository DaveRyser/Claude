-- Blackbucks, Schritt 34: Das Laden der App braucht in der Datenbank weniger Rechenzeit. An der App und an den Daten ändert sich nichts.
-- Bisher hat Postgres bei jedem Laden für jede Person auf jeder Karte neu geprüft, ob du Admin oder Coach bist. Jetzt prüft es das nur noch einmal.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 33 ausführen, dann diesen.'; end if;
  if private.stand() < 33 then raise exception 'Zuerst den Text von Schritt 33 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 34 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 34 $$;

-- Zwei Schreibweisen sorgen dafür, dass etwas nur einmal gerechnet wird: «(select private.is_admin())» gilt für die ganze Abfrage, «offset 0» für eine Karte.
-- Ohne sie setzt Postgres den Aufruf überall dort ein, wo das Ergebnis gebraucht wird, also bei jeder Person nochmals.

-- ---- Die Karten der Trainings ----
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security definer set search_path = '' as $$  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.teams, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.teams && (select private.my_teams()) as member, k.kann as can,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      -- der Plan dazu, für Coaches und für alle, mit denen er geteilt ist
      (select json_build_object('id', p.id, 'titel', p.titel) from private.plaene p where p.training_id = t.id and private.plan_sicht(p)) as plan,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id
         where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team]) and (v.coming or k.kann)) as people
    from public.trainings t cross join lateral (select private.can_train(t.teams) as kann offset 0) k where t.ends_at > now() and t.teams && p_teams and (select private.my_teams()) is not null
      and (t.teams && (select private.my_teams()) or (select private.is_admin()) or (select private.coach_teams()) is not null)
    order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x$$;

-- ---- Events ----
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && (select private.my_teams())) as member, k.kann as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, case when a.alle then n.no end as no, case when a.alle then n.wait end as wait,
      case when k.kann then json_build_object('at', e.push_at, 'text', e.push_text, 'sent', e.push_sent_at) end as push,
      -- Resultate sehen alle, die den Gameday sehen. «res»: diese Person darf sie jetzt eintragen.
      (select json_agg(json_build_object('team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie) order by s.nr) from private.spiele s where s.event_id = e.id) as games,
      coalesce(cardinality(private.spiel_teams(e.id)) > 0, false) as res,
      -- Ablauf und Abstimmung. Gezählt wird nur, wer eingeladen ist und nicht abgesagt hat.
      private.extra_json(e) as extra, case when private.ist_film(e) then true end as film,
      (select json_build_object('s', s.name, 'bis', w.bis, 'teams', (select coalesce(json_agg(json_build_object('key', x.team, 'done', x.fertig)), '[]') from private.mvp_stand(s.id, auth.uid()) x))
        from private.wahl() w join private.saisons s on s.id = w.saison_id where w.event_id = e.id and (e.teams is null or e.teams && (select private.my_teams()))) as wahl,
      case when private.ist_hv(e) and not e.cancelled and (select private.is_admin()) and e.starts_at > now() and e.starts_at < now() + interval '100 days' and private.saison_ab() < e.starts_at - interval '183 days'
        and not exists (select 1 from private.saisons s where s.ab > now() and s.ab < e.starts_at) then true end as neu
    from (select private.alle_antworten() as alle offset 0) a, public.events e cross join lateral (select private.can_plan(e) as kann offset 0) k,
      lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and (select private.my_teams()) is not null and (e.teams is null or e.teams && (select private.my_teams()) or (select private.leitung())) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x$$;
