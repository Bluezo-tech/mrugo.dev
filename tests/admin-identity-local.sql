-- Run in the isolated synthetic admin database after the preparation migration.
begin;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","email":"bluezotech@gmail.com"}',false);
set role authenticated;
select public.portfolio_is_admin() as legacy_email_allowed;
reset role;
insert into portfolio_private.admin_user_ids(user_id) values ('11111111-1111-1111-1111-111111111111');
update portfolio_private.admin_auth_config set use_user_ids=true where singleton;
set role authenticated;
select public.portfolio_is_admin() as confirmed_id_allowed;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222","email":"bluezotech@gmail.com"}',false);
select public.portfolio_is_admin() as same_email_other_id_denied;
rollback;
