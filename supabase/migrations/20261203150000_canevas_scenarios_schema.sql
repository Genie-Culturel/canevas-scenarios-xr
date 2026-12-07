-- Canevas scénarios XR : base partagée de l'équipe Génie Culturel.
-- Le format du canevas (document JSON « gc-ltt-scenario ») est conservé tel quel dans scenarios.data ;
-- les fichiers (photos, vidéos, audio, documents) sont dans le bucket privé « scenario-media ».

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Liste blanche de l'équipe : seuls ces e-mails (confirmés) accèdent aux données.
create table public.team_members (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  display_name text not null default '',
  role text not null default 'editor' check (role in ('editor','admin')),
  added_at timestamptz not null default now()
);
comment on table public.team_members is 'E-mails autorisés à lire et modifier les scénarios. Gérer depuis le tableau de bord (SQL ou Table Editor).';

create or replace function private.is_team_member()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.team_members t on t.email = lower(u.email)
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_team_member() from public, anon;
grant execute on function private.is_team_member() to authenticated;

-- Scénarios : un enregistrement par scénario ou variante du canevas (même identifiant que dans l'app).
create table public.scenarios (
  id text primary key check (length(id) between 1 and 200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000000),
  title text not null default '',
  reference text not null default '',
  scenario_id text not null default '',
  variant_number integer not null default 0,
  variant_label text not null default '',
  training_level text not null default '',
  scenario_title text not null default '',
  institution text not null default '',
  modality text not null default '',
  version integer not null default 1,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index scenarios_scenario_id_idx on public.scenarios (scenario_id);
create index scenarios_created_by_idx on public.scenarios (created_by);
create index scenarios_updated_by_idx on public.scenarios (updated_by);

-- Index des médias de chaque scénario (photos, vidéos, audio, documents, liens), tenu à jour automatiquement.
create table public.scenario_media (
  scenario_id text not null references public.scenarios(id) on delete cascade,
  media_id text not null,
  kind text not null check (kind in ('photo','video','audio','document','link')),
  mime_type text not null default '',
  name text not null default '',
  caption text not null default '',
  section text not null default '',
  url text,
  storage_path text,
  size_bytes bigint,
  position integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (scenario_id, media_id)
);
create index scenario_media_storage_path_idx on public.scenario_media (storage_path);

-- Métadonnées dérivées du document, version et auteur de la modification.
create or replace function private.scenarios_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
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
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.version := old.version + 1;
  else
    new.created_by := auth.uid();
    new.created_at := now();
    new.version := 1;
  end if;
  return new;
end;
$$;

create or replace function private.scenarios_sync_media()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.scenario_media where scenario_id = new.id;
  insert into public.scenario_media (scenario_id, media_id, kind, mime_type, name, caption, section, url, storage_path, size_bytes, position)
  select distinct on (m ->> 'id')
    new.id,
    m ->> 'id',
    case
      when m ->> 'type' = 'link' then 'link'
      when m ->> 'type' like 'image/%' then 'photo'
      when m ->> 'type' like 'video/%' then 'video'
      when m ->> 'type' like 'audio/%' then 'audio'
      else 'document'
    end,
    coalesce(m ->> 'type', ''),
    coalesce(m ->> 'name', ''),
    coalesce(m ->> 'caption', ''),
    coalesce(m ->> 'section', ''),
    nullif(m ->> 'url', ''),
    nullif(m ->> 'storagePath', ''),
    case when jsonb_typeof(m -> 'size') = 'number' then (m ->> 'size')::bigint end,
    q.ord::integer
  from jsonb_path_query(new.data, 'lax $.**.media[*]') with ordinality as q(m, ord)
  where jsonb_typeof(m) = 'object' and coalesce(m ->> 'id', '') <> '' and m ? 'type'
  order by m ->> 'id', q.ord;
  return null;
end;
$$;

create trigger scenarios_before_write
  before insert or update on public.scenarios
  for each row execute function private.scenarios_before_write();
create trigger scenarios_sync_media
  after insert or update of data on public.scenarios
  for each row execute function private.scenarios_sync_media();

-- Droits : aucun accès anonyme, l'équipe connectée lit et modifie.
alter table public.team_members enable row level security;
alter table public.scenarios enable row level security;
alter table public.scenario_media enable row level security;

revoke all on public.team_members, public.scenarios, public.scenario_media from anon, authenticated;
grant select on public.team_members to authenticated;
grant select, insert, update on public.scenarios to authenticated;
grant select, insert, delete on public.scenario_media to authenticated;

create policy "Équipe : voir la liste" on public.team_members
  for select to authenticated using ((select private.is_team_member()));

create policy "Équipe : lire les scénarios" on public.scenarios
  for select to authenticated using ((select private.is_team_member()));
create policy "Équipe : créer des scénarios" on public.scenarios
  for insert to authenticated with check ((select private.is_team_member()));
create policy "Équipe : modifier les scénarios" on public.scenarios
  for update to authenticated using ((select private.is_team_member())) with check ((select private.is_team_member()));

create policy "Équipe : lire l'index des médias" on public.scenario_media
  for select to authenticated using ((select private.is_team_member()));
create policy "Équipe : indexer les médias" on public.scenario_media
  for insert to authenticated with check ((select private.is_team_member()));
create policy "Équipe : réindexer les médias" on public.scenario_media
  for delete to authenticated using ((select private.is_team_member()));

-- Stockage des fichiers : bucket privé, liens signés pour l'affichage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scenario-media', 'scenario-media', false, 52428800, array[
  'image/png','image/jpeg','image/webp','image/gif',
  'audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/webm',
  'video/mp4','video/webm','video/quicktime',
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

create policy "Équipe : lire les médias" on storage.objects
  for select to authenticated using (bucket_id = 'scenario-media' and (select private.is_team_member()));
create policy "Équipe : envoyer des médias" on storage.objects
  for insert to authenticated with check (bucket_id = 'scenario-media' and (select private.is_team_member()));
create policy "Équipe : remplacer des médias" on storage.objects
  for update to authenticated using (bucket_id = 'scenario-media' and (select private.is_team_member()))
  with check (bucket_id = 'scenario-media' and (select private.is_team_member()));

insert into public.team_members (email, display_name, role) values ('info@genieculturel.ch', 'Génie Culturel', 'admin');
