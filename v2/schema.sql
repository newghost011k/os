-- Run once in a new Supabase project, using its SQL Editor.
begin;
create role workspace_writer nologin noinherit nobypassrls;
grant usage on schema public, auth to workspace_writer;
grant execute on function auth.uid() to workspace_writer;

create table public.workspace_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('task','attendance','mark','target','portfolio','goal','pack')),
  data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<250000),
  deleted boolean not null,
  rev bigint not null check (rev>0),
  changed_at timestamptz not null default now(),
  primary key (owner_id,id),
  check (deleted or coalesce(length(trim(data->>'title')),0)>0),
  check (deleted or kind not in ('attendance','mark','target','task') or coalesce(length(trim(data->>'course')),0)>0),
  check (deleted or kind <> 'attendance' or coalesce(
    (data->>'due')::date is not null and
    (data->>'held')::int >= (data->>'attended')::int and (data->>'attended')::int >= 0,false)),
  check (deleted or kind <> 'mark' or coalesce(
    (data->>'possible')::numeric > 0 and
    (data->>'earned' is null or (data->>'earned')::numeric between 0 and (data->>'possible')::numeric),false)),
  check (deleted or kind <> 'target' or coalesce(
    (data->>'percent')::int between 1 and 10000 and (data->>'confirmed')::boolean,false))
);
create table public.workspace_receipts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  operation uuid not null,
  item uuid not null,
  revision bigint not null,
  primary key(owner_id,operation),
  foreign key(owner_id,item) references public.workspace_records(owner_id,id) on delete cascade
);
alter table public.workspace_records enable row level security;
alter table public.workspace_receipts enable row level security;
revoke all on public.workspace_records,public.workspace_receipts from public,anon,authenticated;
grant select on public.workspace_records to authenticated;
grant select,insert,update on public.workspace_records to workspace_writer;
grant select,insert on public.workspace_receipts to workspace_writer;
create policy read_self on public.workspace_records for select to authenticated
  using ((select auth.uid())=owner_id);
create policy write_self on public.workspace_records to workspace_writer
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy own_receipts on public.workspace_receipts to workspace_writer
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

create function public.workspace_write(item_id uuid,item_kind text,body jsonb,
  removed boolean,expected bigint,operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  current_row public.workspace_records;
  prior uuid;
begin
  if actor is null or expected is null or expected<0 then raise exception 'Invalid actor or revision'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,0));
  select * into current_row from public.workspace_records where owner_id=actor and id=item_id;
  select item into prior from public.workspace_receipts r
    where r.owner_id=actor and r.operation=workspace_write.operation;
  if prior is not null and prior<>item_id then raise exception 'Operation already used'; end if;
  if prior is null and coalesce(current_row.rev,0)=expected then
    if current_row.kind is not null and current_row.kind<>item_kind then raise exception 'Type mismatch'; end if;
    insert into public.workspace_records(owner_id,id,kind,data,deleted,rev)
      values(actor,item_id,item_kind,case when removed then '{}'::jsonb else body end,removed,expected+1)
      on conflict(owner_id,id) do update set data=excluded.data,deleted=excluded.deleted,
        rev=excluded.rev,changed_at=now() returning * into current_row;
    insert into public.workspace_receipts values(actor,operation,item_id,current_row.rev);
  end if;
  if current_row.id is null then raise exception 'Missing remote revision'; end if;
  return to_jsonb(current_row)-'owner_id'-'changed_at';
end $$;
grant create on schema public to workspace_writer;
alter function public.workspace_write(uuid,text,jsonb,boolean,bigint,uuid) owner to workspace_writer;
revoke create on schema public from workspace_writer;
revoke all on function public.workspace_write(uuid,text,jsonb,boolean,bigint,uuid) from public,anon;
grant execute on function public.workspace_write(uuid,text,jsonb,boolean,bigint,uuid) to authenticated;
commit;

