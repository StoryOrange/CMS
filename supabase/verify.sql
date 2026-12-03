-- Read-only verification for StoryOrange CMS.
-- Run the whole script: one result set returns all checks as section/data rows.
select 'rls_tables' as section,
       coalesce(jsonb_agg(jsonb_build_object('table',tablename,'rls_enabled',rowsecurity) order by tablename),'[]'::jsonb) as data
from pg_tables
where schemaname='public' and tablename in ('profiles','posts','categories','cms_settings')
union all
select 'profiles_and_roles',
       jsonb_build_object(
         'auth_user_count',(select count(*) from auth.users),
         'profile_count',(select count(*) from public.profiles),
         'roles',(select coalesce(jsonb_agg(jsonb_build_object('role',role,'count',n) order by role),'[]'::jsonb) from (select role,count(*) n from public.profiles group by role) x),
         'admins',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'email',u.email,'role',p.role)), '[]'::jsonb) from public.profiles p left join auth.users u on u.id=p.id where p.role='Admin')
       )
union all
select 'policies',
       coalesce(jsonb_agg(jsonb_build_object('schema',schemaname,'table',tablename,'name',policyname,'command',cmd,'roles',roles,'using',qual,'with_check',with_check) order by schemaname,tablename,policyname),'[]'::jsonb)
from pg_policies where schemaname in ('public','storage')
union all
select 'storage_bucket',
       coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'public',public,'file_size_limit',file_size_limit,'allowed_mime_types',allowed_mime_types)),'[]'::jsonb)
from storage.buckets where id='cms-media'
union all
select 'triggers',
       coalesce(jsonb_agg(jsonb_build_object('schema',event_object_schema,'table',event_object_table,'name',trigger_name,'timing',action_timing,'event',event_manipulation) order by event_object_schema,event_object_table,trigger_name),'[]'::jsonb)
from information_schema.triggers
where (event_object_schema='public' and event_object_table in ('profiles','posts'))
   or (event_object_schema='auth' and event_object_table='users')
union all
select 'privileged_function_grants',
       coalesce(jsonb_agg(jsonb_build_object('schema',n.nspname,'function',p.proname,'security_definer',p.prosecdef,
         'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
         'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE')) order by n.nspname,p.proname),'[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where (n.nspname='public' and p.proname in ('current_user_role','is_admin','guard_profile_role_change','handle_new_auth_user','rls_auto_enable','guard_post_write'))
   or (n.nspname='private' and p.proname in ('current_user_role','is_admin'));
