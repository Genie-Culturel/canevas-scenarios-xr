-- Prénom et nom saisis à l'inscription (auth.users.raw_user_meta_data.full_name)
-- copiés vers member_access.name, pour la carte « Connecté en tant que »
-- et la liste « Comptes en attente de rôle ». Ne remplace pas un nom déjà renseigné.

create or replace function private.on_auth_user_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  display_name text;
begin
  if new.email is null then return new; end if;
  display_name := left(trim(both from coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    ''
  )), 80);
  insert into public.member_access (email, name, self_signup)
    values (lower(new.email), display_name, true)
    on conflict (email) do update
      set name = excluded.name
      where public.member_access.name = ''
        and excluded.name <> '';
  if new.email_confirmed_at is not null then
    update public.member_access
      set user_id = new.id
      where email = lower(new.email) and user_id is distinct from new.id;
  end if;
  return new;
end;
$$;

update public.member_access m
set name = left(trim(both from coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), 80)
from auth.users u
where lower(u.email) = m.email
  and m.name = ''
  and length(trim(both from coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''))) > 0;
