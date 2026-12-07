-- Suppressions réservées aux administrateurs et limite de 200 Mo par fichier.
-- Règles appliquées par la base (RLS), pas seulement par l'interface :
--  * scénario : Super admin partout ; administrateur de site pour les scénarios de SON site ; éditeur et lecteur jamais.
--  * membre (ligne member_access) : Super admin pour tout le monde sauf lui-même et le dernier Super admin actif ;
--    administrateur de site pour les éditeurs et lecteurs de SON site uniquement.
--  * la suppression d'un membre supprime aussi son compte de connexion (auth.users) : plus aucun accès, adresse réutilisable.
--  * les fichiers d'un scénario se suppriment par l'API Storage (jamais par SQL, qui laisserait des fichiers orphelins) :
--    la règle ci-dessous autorise exactement les mêmes personnes que pour le scénario.

-- 1. Limite par fichier : 200 Mo (le plafond global « Upload file size limit » du projet doit être ≥ 200 Mo)
update storage.buckets set file_size_limit = 209715200 where id = 'scenario-media';

-- 2. Fonctions d'accès (schéma privé, non exposé par l'API)
create or replace function private.can_delete_scenario(p_site text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select a.role = 'admin' or (a.role = 'site-admin' and a.site_id <> '' and a.site_id = p_site)
    from (select (private.my_access()).*) a where a.role is not null
  ), false);
$$;

-- Dossier de stockage d'un scénario : même nettoyage que fileName() dans app.js.
create or replace function private.media_folder(p_id text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(right(regexp_replace(p_id, '[^a-zA-Z0-9._-]', '_', 'g'), 100), ''), 'media');
$$;

create or replace function private.can_delete_media_path(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.scenarios s
    where private.media_folder(s.id) = split_part(p_name, '/', 1) and private.can_delete_scenario(s.site_id)
  );
$$;

revoke all on function private.can_delete_scenario(text), private.media_folder(text), private.can_delete_media_path(text) from public, anon;
grant execute on function private.can_delete_scenario(text), private.media_folder(text), private.can_delete_media_path(text) to authenticated;

-- 3. Scénarios : suppression (les lignes scenario_media partent en cascade)
grant delete on public.scenarios to authenticated;
create policy "Rôle : supprimer un scénario de son périmètre" on public.scenarios for delete to authenticated
  using ((select private.can_delete_scenario(site_id)));

-- 4. Fichiers des scénarios supprimables : voir (liste des fichiers du dossier) et supprimer
create policy "Rôle : voir les fichiers d'un scénario supprimable" on storage.objects for select to authenticated
  using (bucket_id = 'scenario-media' and (select private.can_delete_media_path(name)));
create policy "Rôle : supprimer les fichiers d'un scénario supprimable" on storage.objects for delete to authenticated
  using (bucket_id = 'scenario-media' and (select private.can_delete_media_path(name)));

-- 5. Membres : Super admin (tous) ou administrateur de site (éditeurs et lecteurs de son site)
drop policy "Accès : supprimer (Super admin)" on public.member_access;
create policy "Accès : supprimer un membre de son périmètre" on public.member_access for delete to authenticated
  using ((select private.access_role()) = 'admin'
    or ((select private.access_role()) = 'site-admin' and role in ('editor','reader')
        and site_id <> '' and site_id = (select private.access_site())));

-- Garde-fou : on ne supprime pas son propre accès (en plus de « au moins un Super admin actif »)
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
  if tg_op = 'DELETE' and auth.uid() is not null and (old.user_id = auth.uid() or old.email = private.my_email()) then
    raise exception 'Vous ne pouvez pas supprimer votre propre accès.';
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

-- Le compte de connexion du membre supprimé est supprimé avec lui (sessions et identités en cascade).
-- Les scénarios qu'il a créés restent (created_by devient vide).
create or replace function private.member_access_after_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users where (old.user_id is not null and id = old.user_id) or lower(email) = old.email;
  return null;
end;
$$;
revoke all on function private.member_access_after_delete() from public, anon, authenticated;
create trigger member_access_after_delete after delete on public.member_access
  for each row execute function private.member_access_after_delete();
