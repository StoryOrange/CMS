-- Read-only verification for StoryOrange CMS. Does not expose user emails.
select 'public_tables_rls' as section,
       coalesce(jsonb_agg(jsonb_build_object('table',c.relname,'rls_enabled',c.relrowsecurity) order by c.relname),'[]'::jsonb) as data
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
union all
select 'profile_roles',
       jsonb_build_object('profile_count',(select count(*) from public.profiles),
         'roles',(select coalesce(jsonb_agg(jsonb_build_object('role',role,'count',n) order by role),'[]'::jsonb)
                  from (select role,count(*) n from public.profiles group by role) x))
union all
select 'anon_table_privileges',
       coalesce(jsonb_agg(jsonb_build_object('table',c.relname,
         'select',has_table_privilege('anon',c.oid,'SELECT'),
         'insert',has_table_privilege('anon',c.oid,'INSERT'),
         'update',has_table_privilege('anon',c.oid,'UPDATE'),
         'delete',has_table_privilege('anon',c.oid,'DELETE'),
         'truncate',has_table_privilege('anon',c.oid,'TRUNCATE'),
         'rls_enabled',c.relrowsecurity) order by c.relname),'[]'::jsonb)
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
union all
select 'role_guard',
       jsonb_build_object('trigger_count',(select count(*) from pg_trigger t
          join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
          where n.nspname='public' and c.relname='profiles' and t.tgname='profiles_guard_role' and not t.tgisinternal),
         'private_schema_anon_usage',has_schema_privilege('anon','private','USAGE'),
         'private_role_helper_anon_exec',has_function_privilege('anon','private.current_user_role()','EXECUTE'))
union all
select 'storage_bucket',
       coalesce(jsonb_agg(jsonb_build_object('id',id,'public',public,'file_size_limit',file_size_limit,
         'allowed_mime_types',allowed_mime_types)),'[]'::jsonb)
from storage.buckets where id='cms-media';
