-- Archive des brouillons avant suppression (abandon explicite ou publication).
--
-- Contexte (v.1.3) : delete_scenario_draft effaçait définitivement la ligne active
-- sans copie. Un clic accidentel sur « Abandonner / Verwerfen » pouvait faire
-- disparaître plusieurs heures de travail auto-sauvegé.
--
-- Modèle :
--  * scenario_draft_archives : instantané complet (data + métadonnées) avant retrait
--    de scenario_drafts. Raison typique : 'discard' | 'published'.
--  * delete_scenario_draft archive puis supprime (paramètre p_reason optionnel,
--    défaut 'discard'). Signature élargie : l’ancien appel à un seul argument
--    reste valide grâce à la valeur par défaut.
--  * publish_scenario_core archive aussi le brouillon de l’auteur (raison
--    'published') avant de l’effacer.
--  * Lecture de l’archive : uniquement le propriétaire (RLS). Pas d’UI de
--    restauration dans l’app pour l’instant — récupération manuelle documentée
--    ci-dessous (à faire avec accord / Super admin).
--
-- Récupération manuelle (SQL, hors app) — réinjecter le dernier abandon d’une personne :
--   insert into public.scenario_drafts as d
--     (scenario_id, user_id, author_name, author_email, data, base_version, changed_block_ids, updated_at)
--   select a.scenario_id, a.user_id, a.author_name, a.author_email, a.data, a.base_version,
--          a.changed_block_ids, now()
--   from public.scenario_draft_archives a
--   where a.id = '<archive-uuid>'
--   on conflict (scenario_id, user_id) do update set
--     author_name = excluded.author_name,
--     author_email = excluded.author_email,
--     data = excluded.data,
--     base_version = excluded.base_version,
--     changed_block_ids = excluded.changed_block_ids,
--     updated_at = now();
-- Puis demander à la personne de recharger le scénario (rappels brouillon serveur).

-- 1. Table d’archive
create table public.scenario_draft_archives (
  id uuid primary key default gen_random_uuid(),
  scenario_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '' check (length(author_name) <= 320),
  author_email text not null default '' check (length(author_email) <= 320),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000000),
  base_version integer not null check (base_version >= 1),
  changed_block_ids text[] not null default '{}'::text[],
  draft_updated_at timestamptz,
  discarded_at timestamptz not null default now(),
  reason text not null default 'discard' check (
    length(reason) between 1 and 40
    and reason ~ '^[a-z][a-z0-9_]*$'
  )
);
comment on table public.scenario_draft_archives is
  'Copies de sécurité des brouillons retirés (abandon ou publication). Pas de cascade sur scenarios : l’archive survit à la suppression du scénario.';
create index scenario_draft_archives_scenario_idx on public.scenario_draft_archives (scenario_id, discarded_at desc);
create index scenario_draft_archives_user_idx on public.scenario_draft_archives (user_id, discarded_at desc);
create index scenario_draft_archives_reason_idx on public.scenario_draft_archives (reason, discarded_at desc);

alter table public.scenario_draft_archives enable row level security;
revoke all on public.scenario_draft_archives from anon, authenticated;
grant select on public.scenario_draft_archives to authenticated;
-- Pas d’INSERT/UPDATE/DELETE directs pour authenticated : écriture uniquement via RPC SECURITY DEFINER.

create policy "Archive brouillon : lire la sienne" on public.scenario_draft_archives
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 2. Helper interne : copier une ligne active vers l’archive
create or replace function private.archive_scenario_draft_row(
  p_row public.scenario_drafts,
  p_reason text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_reason text := left(lower(btrim(coalesce(nullif(p_reason, ''), 'discard'))), 40);
begin
  if p_row.scenario_id is null or p_row.user_id is null then
    return null;
  end if;
  if v_reason !~ '^[a-z][a-z0-9_]*$' then
    v_reason := 'discard';
  end if;
  insert into public.scenario_draft_archives (
    scenario_id, user_id, author_name, author_email, data, base_version,
    changed_block_ids, draft_updated_at, discarded_at, reason
  ) values (
    p_row.scenario_id, p_row.user_id, p_row.author_name, p_row.author_email, p_row.data,
    p_row.base_version, p_row.changed_block_ids, p_row.updated_at, now(), v_reason
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function private.archive_scenario_draft_row(public.scenario_drafts, text) from public, anon;
-- Appelée depuis publish_scenario_core (non SECURITY DEFINER) et delete_scenario_draft.
grant execute on function private.archive_scenario_draft_row(public.scenario_drafts, text) to authenticated;

-- 3. delete_scenario_draft : archive puis supprime (p_reason optionnel)
-- Remplace l’ancienne signature à 1 argument pour éviter une surcharge ambiguë.
drop function if exists public.delete_scenario_draft(text);

create or replace function public.delete_scenario_draft(
  p_scenario_id text,
  p_reason text default 'discard'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  n integer := 0;
  v_row public.scenario_drafts%rowtype;
  v_archive uuid;
begin
  if v_uid is null then
    raise exception 'Connexion requise.' using errcode = '28000';
  end if;
  if p_scenario_id is null or length(p_scenario_id) not between 1 and 200 then
    raise exception 'Identifiant de scénario invalide.' using errcode = '22023';
  end if;

  select * into v_row
  from public.scenario_drafts
  where scenario_id = p_scenario_id and user_id = v_uid
  for update;

  if found then
    v_archive := private.archive_scenario_draft_row(v_row, p_reason);
    delete from public.scenario_drafts
    where scenario_id = p_scenario_id and user_id = v_uid;
    get diagnostics n = row_count;
  end if;

  return jsonb_build_object(
    'ok', true,
    'deleted', n,
    'archived', n > 0,
    'archive_id', v_archive
  );
end;
$$;

-- 4. Publication : archiver le brouillon de l’auteur avant effacement
create or replace function private.publish_scenario_core(
  p_id text, p_data jsonb, p_base integer, p_comment text, p_restored integer
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  r record;
  cur record;
  v_no integer;
  v_row public.scenario_drafts%rowtype;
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

  select * into v_row from public.scenario_drafts
  where scenario_id = p_id and user_id = (select auth.uid());
  if found then
    perform private.archive_scenario_draft_row(v_row, 'published');
  end if;
  delete from public.scenario_drafts where scenario_id = p_id and user_id = (select auth.uid());

  select v.version_no into v_no from public.scenario_versions v where v.scenario_id = p_id order by v.version_no desc limit 1;
  return jsonb_build_object('ok', true, 'version', r.version, 'updated_at', r.updated_at, 'version_no', v_no);
end;
$$;

-- 5. Droits d’exécution (appel à 1 arg toujours possible grâce à DEFAULT)
revoke all on function public.delete_scenario_draft(text, text) from public, anon;
grant execute on function public.delete_scenario_draft(text, text) to authenticated;
