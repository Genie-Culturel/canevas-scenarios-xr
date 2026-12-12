-- Brouillons serveur : une ligne par personne et par scénario (sauvegarde automatique pendant l’édition).
--
-- Modèle :
--  * scenario_drafts : contenu complet du brouillon (data), version de base publiée, blocs touchés, auteur, date.
--  * Lecture / écriture du contenu : uniquement la personne propriétaire de la ligne (RLS).
--  * Métadonnées (qui, quels blocs, quand — PAS le contenu) : visibles aux personnes qui peuvent lire le scénario,
--    via la RPC list_scenario_draft_meta (SECURITY DEFINER, même règle que can_read_scenario).
--  * upsert_scenario_draft / delete_scenario_draft : écriture contrôlée ; lecture du contenu via SELECT RLS.
--  * À la publication réussie (publish_scenario_core), le brouillon de l’auteur est effacé automatiquement.
--  * L’aperçu Super admin reste bloqué côté client (écritures mutantes refusées) ; la base n’a pas de notion d’aperçu.

-- 1. Table
create table public.scenario_drafts (
  scenario_id text not null references public.scenarios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '' check (length(author_name) <= 320),
  author_email text not null default '' check (length(author_email) <= 320),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000000),
  base_version integer not null check (base_version >= 1),
  changed_block_ids text[] not null default '{}'::text[],
  updated_at timestamptz not null default now(),
  primary key (scenario_id, user_id)
);
comment on table public.scenario_drafts is 'Brouillon non publié d’une personne pour un scénario (un seul par couple scénario/utilisateur).';
create index scenario_drafts_scenario_idx on public.scenario_drafts (scenario_id);
create index scenario_drafts_updated_idx on public.scenario_drafts (updated_at desc);

alter table public.scenario_drafts enable row level security;
revoke all on public.scenario_drafts from anon, authenticated;
grant select, insert, update, delete on public.scenario_drafts to authenticated;

-- Contenu : uniquement le propriétaire
create policy "Brouillon : lire le sien" on public.scenario_drafts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Brouillon : créer le sien" on public.scenario_drafts for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.scenarios s
      where s.id = scenario_id
        and (select private.can_write_scenario(s.site_id, s.reference, s.created_by))
    )
  );
create policy "Brouillon : modifier le sien" on public.scenario_drafts for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.scenarios s
      where s.id = scenario_id
        and (select private.can_write_scenario(s.site_id, s.reference, s.created_by))
    )
  );
create policy "Brouillon : supprimer le sien" on public.scenario_drafts for delete to authenticated
  using (user_id = (select auth.uid()));

-- 2. Upsert contrôlé (auteur = accès courant)
-- SECURITY DEFINER après contrôle explicite can_write_scenario (évite les angles morts RLS sur INSERT via RPC).
create or replace function public.upsert_scenario_draft(
  p_scenario_id text,
  p_data jsonb,
  p_base_version integer,
  p_changed_block_ids text[] default '{}'::text[]
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := private.my_email();
  v_name text;
  v_row public.scenario_drafts%rowtype;
  v_blocks text[];
begin
  if v_uid is null or v_email is null then
    raise exception 'Connexion requise.' using errcode = '28000';
  end if;
  if p_scenario_id is null or length(p_scenario_id) not between 1 and 200 then
    raise exception 'Identifiant de scénario invalide.' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Brouillon invalide.' using errcode = '22023';
  end if;
  if p_base_version is null or p_base_version < 1 then
    raise exception 'Version de base invalide.' using errcode = '22023';
  end if;
  -- Doit pouvoir écrire le scénario (même règle que la publication)
  if not exists (
    select 1 from public.scenarios s
    where s.id = p_scenario_id
      and (select private.can_write_scenario(s.site_id, s.reference, s.created_by))
  ) then
    raise exception 'Action non autorisée pour votre rôle.' using errcode = '42501';
  end if;

  select nullif(btrim(m.name), '') into v_name from public.member_access m where m.email = v_email;
  v_blocks := coalesce((
    select array_agg(distinct x) filter (where x is not null and length(x) between 1 and 200)
    from unnest(coalesce(p_changed_block_ids, '{}'::text[])) as t(x)
  ), '{}'::text[]);

  insert into public.scenario_drafts as d
    (scenario_id, user_id, author_name, author_email, data, base_version, changed_block_ids, updated_at)
  values (
    p_scenario_id, v_uid,
    left(coalesce(v_name, v_email, ''), 320),
    left(coalesce(v_email, ''), 320),
    p_data, p_base_version, v_blocks, now()
  )
  on conflict (scenario_id, user_id) do update set
    author_name = excluded.author_name,
    author_email = excluded.author_email,
    data = excluded.data,
    base_version = excluded.base_version,
    changed_block_ids = excluded.changed_block_ids,
    updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'scenario_id', v_row.scenario_id,
    'user_id', v_row.user_id,
    'updated_at', v_row.updated_at,
    'base_version', v_row.base_version,
    'changed_block_ids', to_jsonb(v_row.changed_block_ids)
  );
end;
$$;

create or replace function public.delete_scenario_draft(p_scenario_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Connexion requise.' using errcode = '28000';
  end if;
  delete from public.scenario_drafts
  where scenario_id = p_scenario_id and user_id = (select auth.uid());
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'deleted', n);
end;
$$;

-- 3. Métadonnées (sans data) pour les personnes qui peuvent lire le scénario
create or replace function public.list_scenario_draft_meta(p_scenario_id text default null)
returns table (
  scenario_id text,
  user_id uuid,
  author_name text,
  author_email text,
  base_version integer,
  changed_block_ids text[],
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.scenario_id, d.user_id, d.author_name, d.author_email, d.base_version, d.changed_block_ids, d.updated_at
  from public.scenario_drafts d
  join public.scenarios s on s.id = d.scenario_id
  where (p_scenario_id is null or d.scenario_id = p_scenario_id)
    and (select private.can_read_scenario(s.site_id, s.reference, s.created_by))
  order by d.updated_at desc;
$$;

revoke all on function public.upsert_scenario_draft(text, jsonb, integer, text[]),
  public.delete_scenario_draft(text),
  public.list_scenario_draft_meta(text) from public, anon;
grant execute on function public.upsert_scenario_draft(text, jsonb, integer, text[]),
  public.delete_scenario_draft(text),
  public.list_scenario_draft_meta(text) to authenticated;

-- 4. Effacer le brouillon de l’auteur à la publication réussie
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
  delete from public.scenario_drafts where scenario_id = p_id and user_id = (select auth.uid());
  select v.version_no into v_no from public.scenario_versions v where v.scenario_id = p_id order by v.version_no desc limit 1;
  return jsonb_build_object('ok', true, 'version', r.version, 'updated_at', r.updated_at, 'version_no', v_no);
end;
$$;
