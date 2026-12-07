-- Connexion par e-mail et rôles (remplace les codes d'accès et la table team_members).
-- Rôles repris du canevas : admin (Super admin), site-admin, editor, reader.
-- Une ligne par e-mail (en minuscules) : elle peut être préparée par un administrateur
-- avant la création du compte. Sans rôle (inscription libre en attente), aucun accès.
-- Un rôle ne s'applique qu'à une adresse e-mail confirmée.

-- 1. Annuaire des institutions et sites (même structure JSON que le canevas)
create table public.access_directory (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null check (jsonb_typeof(data -> 'institutions') = 'array' and jsonb_typeof(data -> 'sites') = 'array'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
insert into public.access_directory (id, data) values (1, '{
  "institutions": [{"id":"hearc-sante","name":"HE-Arc Santé"},{"id":"hopital-valais","name":"Hôpital du Valais"}],
  "sites": [
    {"id":"hearc-sante","institutionId":"hearc-sante","name":"HE-Arc Santé Soins Infirmiers","active":true},
    {"id":"hearc-physiotherapie","institutionId":"hearc-sante","name":"HE-Arc Santé Physiothérapie","active":false},
    {"id":"hvs-ltt","institutionId":"hopital-valais","name":"Hôpital du Valais – LTT","active":true}
  ]}');

-- 2. Accès par e-mail
create table public.member_access (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 320),
  name text not null default '' check (length(name) <= 200),
  role text check (role in ('admin','site-admin','editor','reader')),
  active boolean not null default true,
  site_id text not null default '' check (length(site_id) <= 200),
  reference_role text not null default '' check (reference_role in ('','pedagogical','clinical','both')),
  approve_requests boolean not null default false,
  scenario_refs text[] not null default '{}' check (cardinality(scenario_refs) <= 500),
  user_id uuid unique references auth.users(id) on delete set null,
  invited_by uuid references auth.users(id) on delete set null,
  self_signup boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (role is distinct from 'site-admin' or site_id <> '')
);
comment on table public.member_access is 'Accès au canevas par e-mail : rôle, site et scénarios. Ligne sans rôle = compte en attente d''attribution.';
create index member_access_site_idx on public.member_access (site_id);
create index member_access_invited_by_idx on public.member_access (invited_by);

-- 3. Fonctions d'accès (schéma privé, non exposé par l'API)
create or replace function private.my_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

create or replace function private.my_access()
returns public.member_access language sql stable security definer set search_path = '' as $$
  select m.* from public.member_access m
  where m.email = private.my_email() and m.active and m.role is not null
  limit 1;
$$;

create or replace function private.access_role()
returns text language sql stable security definer set search_path = '' as $$ select (private.my_access()).role; $$;
create or replace function private.access_site()
returns text language sql stable security definer set search_path = '' as $$ select (private.my_access()).site_id; $$;

-- Même règle que permitsProfile + scénarios créés par la personne (équivalent des « owned » locaux).
create or replace function private.can_read_scenario(p_site text, p_reference text, p_created_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.role = 'admin' then true
      when a.role = 'site-admin' then a.site_id <> '' and a.site_id = p_site
      else p_reference = any (a.scenario_refs)
    end
    or (a.role in ('editor','site-admin') and p_created_by is not null and p_created_by = (select auth.uid()))
    from (select (private.my_access()).*) a where a.role is not null
  ), false);
$$;

create or replace function private.can_write_scenario(p_site text, p_reference text, p_created_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.access_role() in ('admin','site-admin','editor'), false)
     and private.can_read_scenario(p_site, p_reference, p_created_by);
$$;

-- Création : Super admin partout ; administrateur de site et éditeur sur leur site (ou un scénario attribué).
create or replace function private.can_create_scenario(p_site text, p_reference text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select a.role = 'admin'
      or (a.role in ('site-admin','editor') and ((a.site_id <> '' and a.site_id = p_site) or p_reference = any (a.scenario_refs)))
    from (select (private.my_access()).*) a where a.role is not null
  ), false);
$$;

revoke all on function private.my_email(), private.my_access(), private.access_role(), private.access_site(),
  private.can_read_scenario(text,text,uuid), private.can_write_scenario(text,text,uuid), private.can_create_scenario(text,text) from public, anon;
grant execute on function private.my_email(), private.my_access(), private.access_role(), private.access_site(),
  private.can_read_scenario(text,text,uuid), private.can_write_scenario(text,text,uuid), private.can_create_scenario(text,text) to authenticated;

-- 4. Site de chaque scénario (même calcul que siteForScenario du canevas)
alter table public.scenarios add column site_id text not null default '';
create index scenarios_site_idx on public.scenarios (site_id);
create index scenarios_reference_idx on public.scenarios (reference);

create or replace function private.scenario_site(d jsonb)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    nullif(d #>> '{scenarioInfo,siteId}', ''),
    case
      when coalesce(d #>> '{scenarioInfo,reference}','') like 'HEARC-PHY-%' then 'hearc-physiotherapie'
      when coalesce(d #>> '{scenarioInfo,reference}','') like 'HEARC-%' then 'hearc-sante'
      when coalesce(d #>> '{scenarioInfo,reference}','') like 'LTT-%' then 'hvs-ltt'
    end,
    'site-' || trim(both '-' from regexp_replace(
      lower(translate(coalesce(d #>> '{scenarioInfo,institution}',''),
        'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñŸÿ',
        'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYy')),
      '[^a-z0-9]+', '-', 'g'))
  );
$$;

create or replace function private.scenarios_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.title := coalesce(new.data #>> '{situation,title}', '');
  new.reference := coalesce(new.data #>> '{scenarioInfo,reference}', '');
  new.scenario_id := coalesce(nullif(new.data #>> '{scenarioInfo,scenarioId}', ''), new.data #>> '{scenarioInfo,reference}', '');
  new.variant_number := coalesce((new.data #>> '{scenarioInfo,variantNumber}')::integer, 0);
  new.variant_label := coalesce(new.data #>> '{scenarioInfo,variantLabel}', '');
  new.training_level := coalesce(new.data #>> '{scenarioInfo,trainingLevel}', '');
  new.scenario_title := coalesce(nullif(new.data #>> '{scenarioInfo,scenarioTitle}', ''), new.data #>> '{situation,title}', '');
  new.institution := coalesce(new.data #>> '{scenarioInfo,institution}', '');
  new.modality := coalesce(new.data #>> '{scenarioInfo,modality}', '');
  new.site_id := private.scenario_site(new.data);
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; new.version := old.version + 1;
  else
    new.created_by := auth.uid(); new.created_at := now(); new.version := 1;
  end if;
  return new;
end;
$$;

grant execute on function private.scenario_site(jsonb) to authenticated;
alter table public.scenarios disable trigger scenarios_before_write;
update public.scenarios set site_id = private.scenario_site(data);
alter table public.scenarios enable trigger scenarios_before_write;

-- L'index des médias est tenu par le système (plus d'écriture directe par les utilisateurs).
alter function private.scenarios_sync_media() security definer;

-- 5. Règles d'accès des scénarios et médias (remplacent la règle « équipe »)
drop policy "Équipe : lire les scénarios" on public.scenarios;
drop policy "Équipe : créer des scénarios" on public.scenarios;
drop policy "Équipe : modifier les scénarios" on public.scenarios;
drop policy "Équipe : lire l'index des médias" on public.scenario_media;
drop policy "Équipe : indexer les médias" on public.scenario_media;
drop policy "Équipe : réindexer les médias" on public.scenario_media;
revoke insert, delete on public.scenario_media from authenticated;

create policy "Rôle : lire les scénarios autorisés" on public.scenarios for select to authenticated
  using ((select private.can_read_scenario(site_id, reference, created_by)));
create policy "Rôle : créer un scénario de son périmètre" on public.scenarios for insert to authenticated
  with check ((select private.can_create_scenario(site_id, reference)));
create policy "Rôle : modifier les scénarios autorisés" on public.scenarios for update to authenticated
  using ((select private.can_write_scenario(site_id, reference, created_by)))
  with check ((select private.can_write_scenario(site_id, reference, created_by)));

create policy "Rôle : lire les médias des scénarios autorisés" on public.scenario_media for select to authenticated
  using (exists (select 1 from public.scenarios s where s.id = scenario_media.scenario_id));

drop policy "Équipe : lire les médias" on storage.objects;
drop policy "Équipe : envoyer des médias" on storage.objects;
drop policy "Équipe : remplacer des médias" on storage.objects;
create policy "Rôle : lire les fichiers autorisés" on storage.objects for select to authenticated
  using (bucket_id = 'scenario-media' and (
    exists (select 1 from public.scenario_media m where m.storage_path = storage.objects.name)
    or (owner_id = (select auth.uid())::text and (select private.access_role()) in ('admin','site-admin','editor'))));
create policy "Rôle : envoyer des fichiers" on storage.objects for insert to authenticated
  with check (bucket_id = 'scenario-media' and (select private.access_role()) in ('admin','site-admin','editor'));
create policy "Rôle : remplacer ses fichiers" on storage.objects for update to authenticated
  using (bucket_id = 'scenario-media' and owner_id = (select auth.uid())::text and (select private.access_role()) in ('admin','site-admin','editor'))
  with check (bucket_id = 'scenario-media' and (select private.access_role()) in ('admin','site-admin','editor'));

-- 6. Règles de gestion des accès (mêmes droits que « Utilisateurs et accès »)
alter table public.member_access enable row level security;
alter table public.access_directory enable row level security;
revoke all on public.member_access, public.access_directory from anon, authenticated;
grant select, insert, update, delete on public.member_access to authenticated;
grant select, update on public.access_directory to authenticated;

create policy "Accès : voir sa ligne et les lignes gérées" on public.member_access for select to authenticated
  using (email = (select private.my_email())
    or (select private.access_role()) = 'admin'
    or ((select private.access_role()) = 'site-admin' and (role is null or (site_id = (select private.access_site()) and role in ('editor','reader')))));
create policy "Accès : préparer un accès" on public.member_access for insert to authenticated
  with check ((select private.access_role()) = 'admin'
    or ((select private.access_role()) = 'site-admin' and role in ('editor','reader') and site_id = (select private.access_site())));
create policy "Accès : attribuer ou modifier" on public.member_access for update to authenticated
  using ((select private.access_role()) = 'admin'
    or ((select private.access_role()) = 'site-admin' and (role is null or (site_id = (select private.access_site()) and role in ('editor','reader')))))
  with check ((select private.access_role()) = 'admin'
    or ((select private.access_role()) = 'site-admin' and role in ('editor','reader') and site_id = (select private.access_site())));
create policy "Accès : supprimer (Super admin)" on public.member_access for delete to authenticated
  using ((select private.access_role()) = 'admin');

create policy "Annuaire : lire" on public.access_directory for select to authenticated
  using ((select private.access_role()) is not null);
create policy "Annuaire : modifier (Super admin)" on public.access_directory for update to authenticated
  using ((select private.access_role()) = 'admin') with check ((select private.access_role()) = 'admin');

-- Garde-fous : e-mail en minuscules, auteur, au moins un Super admin actif, pas d'auto-promotion.
create or replace function private.member_access_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT','UPDATE') then
    new.email := lower(btrim(new.email));
    new.updated_at := now();
    if tg_op = 'INSERT' then
      new.created_at := now();
      if auth.uid() is not null then
        new.invited_by := auth.uid(); new.self_signup := false;
        new.user_id := (select u.id from auth.users u where lower(u.email) = new.email and u.email_confirmed_at is not null limit 1);
      end if;
    else new.created_at := old.created_at; new.invited_by := old.invited_by; new.self_signup := old.self_signup;
      if auth.uid() is not null and new.email is distinct from old.email and old.user_id is not null then
        raise exception 'L''e-mail d''un compte existant ne peut pas être modifié.';
      end if;
      if auth.uid() is not null then new.user_id := old.user_id; end if;
    end if;
  end if;
  if tg_op in ('UPDATE','DELETE') and old.role = 'admin' and old.active
     and (tg_op = 'DELETE' or new.role is distinct from 'admin' or not new.active)
     and not exists (select 1 from public.member_access m where m.id <> old.id and m.role = 'admin' and m.active) then
    raise exception 'Conservez au moins un accès Super admin actif.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger member_access_guard before insert or update or delete on public.member_access
  for each row execute function private.member_access_guard();

create or replace function private.access_directory_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); new.id := 1; return new; end; $$;
create trigger access_directory_touch before update on public.access_directory
  for each row execute function private.access_directory_touch();

-- 7. Inscription libre : une ligne « en attente » (sans rôle) ; un accès préparé reste intact.
create or replace function private.on_auth_user_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null then return new; end if;
  insert into public.member_access (email, self_signup) values (lower(new.email), true)
    on conflict (email) do nothing;
  if new.email_confirmed_at is not null then
    update public.member_access set user_id = new.id where email = lower(new.email) and user_id is distinct from new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.on_auth_user_change() from public, anon, authenticated;
create trigger on_auth_user_change after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.on_auth_user_change();

-- 8. Reprise de team_members puis suppression de l'ancienne règle « équipe »
insert into public.member_access (email, name, role, active)
  select email, display_name, case when role = 'admin' then 'admin' else 'editor' end, true from public.team_members
  on conflict (email) do update set role = excluded.role;
drop table public.team_members;
-- Comptes déjà existants : ligne en attente (sans rôle) s'ils n'ont pas encore d'accès.
insert into public.member_access (email, self_signup) select lower(email), true from auth.users where email is not null on conflict (email) do nothing;
update public.member_access m set user_id = u.id from auth.users u where lower(u.email) = m.email and u.email_confirmed_at is not null;
drop function private.is_team_member();
