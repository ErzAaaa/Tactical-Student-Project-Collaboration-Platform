-- Staging pgTAP RLS matrix for P3.
-- Run with: supabase test db -- file supabase/tests/p3_rls_matrix.sql

begin;
create extension if not exists pgtap;

select plan(12);

select is(
  has_table_privilege('authenticated', 'public.applications', 'INSERT'),
  false,
  'authenticated users cannot directly insert applications'
);
select is(
  has_table_privilege('authenticated', 'public.applications', 'UPDATE'),
  false,
  'authenticated users cannot directly update applications'
);
select is(
  has_table_privilege('authenticated', 'public.applications', 'DELETE'),
  false,
  'authenticated users cannot directly delete applications'
);

select has_table('public', 'pow_items', 'pow_items exists');
select has_table('public', 'roles', 'roles exists');
select has_table('public', 'applications', 'applications exists');
select has_table('public', 'notifications', 'notifications exists');

select has_function('public', 'create_application', array['uuid', 'text'], 'create_application exists');
select has_function(
  'public',
  'decide_application',
  array['uuid', 'text', 'text', 'text'],
  'decide_application exists'
);
select has_function('public', 'expire_stale_applications', '{}', 'expire_stale_applications exists');

select is(
  has_function_privilege(
    'authenticated',
    'public.expire_stale_applications()',
    'EXECUTE'
  ),
  false,
  'clients cannot execute expire_stale_applications'
);

select is(
  (select relrowsecurity
   from pg_class
   where oid = 'public.applications'::regclass),
  true,
  'RLS is enabled on applications'
);

select * from finish();
rollback;
