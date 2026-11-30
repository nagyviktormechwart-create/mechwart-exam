-- Élő monitor: újrabeléptetés engedélyezése és Realtime a próbálkozásokra.
alter table student_attempts add column if not exists rejoin_allowed boolean not null default false;

-- Realtime: a tanári kliens a saját dolgozatai próbálkozásainak változásairól értesül (az RLS továbbra is érvényes).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'student_attempts') then
    alter publication supabase_realtime add table public.student_attempts;
  end if;
end $$;
