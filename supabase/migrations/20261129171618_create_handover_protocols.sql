create table public.handover_protocols (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  full_data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  check (jsonb_typeof(full_data) = 'object' and (full_data ->> 'id') is not distinct from id)
);

alter table public.handover_protocols enable row level security;

revoke all on table public.handover_protocols from public, anon, authenticated;
grant select, insert, update on table public.handover_protocols to authenticated;

create policy "Users can access their own handover protocols"
  on public.handover_protocols
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
