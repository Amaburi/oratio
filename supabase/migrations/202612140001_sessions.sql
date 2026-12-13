begin;
create table public.practice_sessions (
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 id uuid not null,
 created_at timestamptz not null default now(),
 report jsonb not null check(jsonb_typeof(report)='object'),
 primary key(owner_id,id)
);
alter table public.practice_sessions enable row level security;
revoke all on public.practice_sessions from public,anon,authenticated;
grant select, insert, update on public.practice_sessions to authenticated;
create policy own_reports on public.practice_sessions for all to authenticated
using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
commit;
