-- Publication et historique des versions des scénarios.
--
-- Modèle : les modifications d'une personne restent un brouillon local (navigateur) jusqu'à un clic sur
-- « Publier les modifications ». La publication envoie tout d'un coup à la base, avec un commentaire facultatif,
-- et crée UNE version dans l'historique, dans la même transaction (RPC public.publish_scenario).
--
--  * scenario_versions : instantané du contenu du scénario (colonne data, qui contient aussi la liste des médias)
--    + liste des médias résumée (colonne media, sans les fichiers), numéro de version, auteur, date, commentaire,
--    restauration ou non. Les 30 dernières versions de chaque scénario sont conservées (élagage par trigger).
--  * Lecture : toute personne qui peut lire le scénario (même règle RLS que la table scenarios) lit ses versions.
--  * Écriture : aucune écriture directe par les clients (aucun droit insert/update/delete). Les versions ne sont
--    créées que par la publication, par un trigger qui s'exécute dans la même transaction que l'écriture du scénario.
--  * Droits de publication : la RPC s'exécute avec les droits de la personne (SECURITY INVOKER) : ce sont donc
--    exactement les règles RLS actuelles de la table scenarios (créer / modifier un scénario de son périmètre)
--    qui s'appliquent ; un lecteur ne peut rien publier.
--  * Conflit : la publication indique la version qu'elle croit remplacer (colonne scenarios.version, déjà incrémentée à
--    chaque écriture). Si quelqu'un a publié entre-temps, rien n'est écrasé : la RPC répond « conflict ».
--    Pour écraser volontairement, le client republie avec la version actuelle : l'autre version reste dans l'historique.
--  * Restauration : public.restore_scenario_version publie un ancien instantané comme NOUVELLE version ;
--    rien n'est supprimé.
--  * Les écritures directes de la table scenarios (anciens onglets) restent possibles et ne créent pas de version ;
--    elles incrémentent scenarios.version et sont donc détectées comme conflit par la publication.

-- 1. Liste résumée des médias d'un document (même extraction que scenarios_sync_media)
create or replace function private.scenario_media_list(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', s.m ->> 'id', 'name', s.m ->> 'name', 'type', s.m ->> 'type', 'caption', s.m ->> 'caption',
      'section', s.m ->> 'section', 'storagePath', s.m ->> 'storagePath', 'url', s.m ->> 'url', 'size', s.m -> 'size'))
    order by s.pos), '[]'::jsonb)
  from (
    select distinct on (q.m ->> 'id') q.m, q.ord as pos
    from jsonb_path_query(d, 'lax $.**.media[*]') with ordinality as q(m, ord)
    where jsonb_typeof(q.m) = 'object' and coalesce(q.m ->> 'id', '') <> '' and q.m ? 'type'
    order by q.m ->> 'id', q.ord
  ) s;
$$;

-- 2. Table des versions
create table public.scenario_versions (
  id uuid primary key default gen_random_uuid(),
  scenario_id text not null references public.scenarios(id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  scenario_version integer not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000000),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  comment text not null default '' check (length(comment) <= 500),
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null default '' check (length(author_name) <= 320),
  is_restore boolean not null default false,
  restored_from integer,
  created_at timestamptz not null default now(),
  unique (scenario_id, version_no)
);
comment on table public.scenario_versions is 'Historique des versions publiées des scénarios (30 dernières par scénario). Créé uniquement par publish_scenario / restore_scenario_version.';
create index scenario_versions_author_idx on public.scenario_versions (author_id);

alter table public.scenario_versions enable row level security;
revoke all on public.scenario_versions from anon, authenticated;
grant select on public.scenario_versions to authenticated;
create policy "Rôle : lire l'historique des scénarios autorisés" on public.scenario_versions for select to authenticated
  using (exists (select 1 from public.scenarios s where s.id = scenario_versions.scenario_id));

-- Une version publiée ne se modifie jamais.
create or replace function private.scenario_versions_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Une version publiée ne peut pas être modifiée.' using errcode = '42501';
end;
$$;
create trigger scenario_versions_immutable before update on public.scenario_versions
  for each row execute function private.scenario_versions_immutable();

-- Élagage : on garde les 30 dernières versions de chaque scénario (le numéro de version ne revient jamais en arrière).
create or replace function private.scenario_versions_prune()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scenario_versions where scenario_id = new.scenario_id and version_no <= new.version_no - 30;
  return null;
end;
$$;
create trigger scenario_versions_prune after insert on public.scenario_versions
  for each row execute function private.scenario_versions_prune();

-- 3. Enregistrement de la version : trigger dans la même transaction que l'écriture du scénario.
-- Il ne s'active que pendant la publication (réglages locaux à la transaction posés par la RPC) ;
-- un client ne peut pas les poser lui-même (l'API ne permet que d'appeler les fonctions du schéma public listées ci-dessous).
create or replace function private.scenarios_record_version()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_email text := private.my_email();
  v_name text;
  v_no integer;
  v_restored integer := nullif(current_setting('app.publish_restored_from', true), '')::integer;
begin
  if coalesce(current_setting('app.publish', true), '') <> '1' then return null; end if;
  select nullif(btrim(m.name), '') into v_name from public.member_access m where m.email = v_email;
  select coalesce(max(v.version_no), 0) + 1 into v_no from public.scenario_versions v where v.scenario_id = new.id;
  insert into public.scenario_versions (scenario_id, version_no, scenario_version, data, media, comment, author_id, author_name, is_restore, restored_from)
  values (new.id, v_no, new.version, new.data, private.scenario_media_list(new.data),
          left(coalesce(current_setting('app.publish_comment', true), ''), 500),
          (select auth.uid()), left(coalesce(v_name, v_email, ''), 320), v_restored is not null, v_restored);
  return null;
end;
$$;
create trigger scenarios_record_version after insert or update on public.scenarios
  for each row execute function private.scenarios_record_version();

-- 4. Réponse de conflit (avec la dernière version connue pour informer la personne)
create or replace function private.scenario_conflict(p_id text)
returns jsonb language plpgsql stable set search_path = '' as $$
declare cur record; last record;
begin
  select s.version, s.updated_at into cur from public.scenarios s where s.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'conflict', true, 'current_version', null); end if;
  select v.version_no, v.author_name, v.comment, v.created_at into last
    from public.scenario_versions v where v.scenario_id = p_id order by v.version_no desc limit 1;
  return jsonb_build_object('ok', false, 'conflict', true, 'current_version', cur.version, 'current_updated_at', cur.updated_at,
    'current_version_no', last.version_no, 'current_author', last.author_name, 'current_comment', last.comment, 'current_at', last.created_at);
end;
$$;

-- 5. Publication : un seul appel = écriture du scénario + version, ou rien (même transaction).
create or replace function private.publish_scenario_core(p_id text, p_data jsonb, p_base integer, p_comment text, p_restored integer)
returns jsonb language plpgsql set search_path = '' as $$
declare r record; cur record; v_no integer;
begin
  if (select auth.uid()) is null then raise exception 'Connexion requise.' using errcode = '28000'; end if;
  if p_id is null or length(p_id) not between 1 and 200 then raise exception 'Identifiant de scénario invalide.' using errcode = '22023'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Scénario invalide.' using errcode = '22023'; end if;
  perform set_config('app.publish', '1', true);
  perform set_config('app.publish_comment', left(btrim(coalesce(p_comment, '')), 500), true);
  perform set_config('app.publish_restored_from', coalesce(p_restored::text, ''), true);
  if p_base is null then
    begin
      insert into public.scenarios (id, data) values (p_id, p_data) returning version, updated_at into r;
    exception when unique_violation then
      perform set_config('app.publish', '', true);
      return private.scenario_conflict(p_id);
    end;
  else
    update public.scenarios set data = p_data where id = p_id and version = p_base returning version, updated_at into r;
    if not found then
      perform set_config('app.publish', '', true);
      select s.version into cur from public.scenarios s where s.id = p_id;
      if not found then raise exception 'Action non autorisée pour votre rôle.' using errcode = '42501'; end if;
      if cur.version <> p_base then return private.scenario_conflict(p_id); end if;
      raise exception 'Action non autorisée pour votre rôle.' using errcode = '42501';
    end if;
  end if;
  perform set_config('app.publish', '', true);
  select v.version_no into v_no from public.scenario_versions v where v.scenario_id = p_id order by v.version_no desc limit 1;
  return jsonb_build_object('ok', true, 'version', r.version, 'updated_at', r.updated_at, 'version_no', v_no);
end;
$$;

create or replace function public.publish_scenario(p_id text, p_data jsonb, p_base_version integer default null, p_comment text default '')
returns jsonb language plpgsql set search_path = '' as $$
begin
  return private.publish_scenario_core(p_id, p_data, p_base_version, p_comment, null);
end;
$$;

-- Restauration : l'instantané d'une ancienne version est publié comme nouvelle version (rien n'est supprimé).
create or replace function public.restore_scenario_version(p_id text, p_version_no integer, p_base_version integer, p_comment text default '')
returns jsonb language plpgsql set search_path = '' as $$
declare v record; stamp text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select sv.data into v from public.scenario_versions sv where sv.scenario_id = p_id and sv.version_no = p_version_no;
  if not found then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  return private.publish_scenario_core(p_id, jsonb_set(v.data, '{updatedAt}', to_jsonb(stamp)), p_base_version,
    coalesce(nullif(btrim(p_comment), ''), 'Restauration de la version n° ' || p_version_no), p_version_no);
end;
$$;

revoke all on function private.scenario_media_list(jsonb), private.scenario_versions_immutable(), private.scenario_versions_prune(),
  private.scenarios_record_version(), private.scenario_conflict(text), private.publish_scenario_core(text,jsonb,integer,text,integer) from public, anon, authenticated;
grant execute on function private.scenario_conflict(text), private.publish_scenario_core(text,jsonb,integer,text,integer) to authenticated;
revoke all on function public.publish_scenario(text,jsonb,integer,text), public.restore_scenario_version(text,integer,integer,text) from public, anon;
grant execute on function public.publish_scenario(text,jsonb,integer,text), public.restore_scenario_version(text,integer,integer,text) to authenticated;

-- 6. Version initiale des scénarios existants (leur état actuel devient la version n° 1 de l'historique).
insert into public.scenario_versions (scenario_id, version_no, scenario_version, data, media, comment, author_id, author_name, created_at)
select s.id, 1, s.version, s.data, private.scenario_media_list(s.data), 'Version initiale (avant l’historique)', s.updated_by,
  left(coalesce(
    (select nullif(btrim(m.name), '') from auth.users u join public.member_access m on m.email = lower(u.email) where u.id = s.updated_by),
    (select lower(u.email) from auth.users u where u.id = s.updated_by), ''), 320),
  s.updated_at
from public.scenarios s;
