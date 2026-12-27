-- Disposable local PostgreSQL test only. Run before schema.sql in an empty cluster.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('test.uid',true)::uuid
$$;
grant usage on schema auth to authenticated;
\i v2/schema.sql
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
select public.workspace_write('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','task','{"title":"Sample","course":"A"}',false,0,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select public.workspace_write('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','task','{"title":"Sample","course":"A"}',false,0,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
do $$ begin
  assert (select count(*)=1 and max(rev)=1 from workspace_records);
  begin
    update workspace_records set data='{}';
    raise exception 'Direct update allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set test.uid='22222222-2222-4222-8222-222222222222';
do $$ begin
  assert not exists(select 1 from public.workspace_records);
  begin
    perform * from workspace_receipts;
    raise exception 'Read receipts allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
select public.workspace_write('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','task','{"title":"Other","course":"B"}',false,0,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
set test.uid='11111111-1111-4111-8111-111111111111';
do $$ begin
  assert (select count(*)=1 and max(data->>'title')='Sample' from public.workspace_records);
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform * from workspace_records;
    raise exception 'Anonymous access allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

