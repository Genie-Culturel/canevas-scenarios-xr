-- Conseil Supabase (performance) : index de la clé étrangère updated_by de l'annuaire.
create index if not exists access_directory_updated_by_idx on public.access_directory (updated_by);
