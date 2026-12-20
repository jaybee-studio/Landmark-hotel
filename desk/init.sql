create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as 'select current_setting(''app.uid'',true)::uuid';
