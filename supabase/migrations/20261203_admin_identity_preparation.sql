-- Deploying this migration preserves current email authorization until the owner
-- confirms user IDs and explicitly switches the one configuration row.
create schema if not exists portfolio_private;
revoke all on schema portfolio_private from public, anon, authenticated;
create table portfolio_private.admin_user_ids (
  user_id uuid primary key,
  added_at timestamptz not null default now()
);
create table portfolio_private.admin_auth_config (
  singleton boolean primary key default true check (singleton),
  use_user_ids boolean not null default false
);
insert into portfolio_private.admin_auth_config(singleton,use_user_ids) values (true,false);
alter table portfolio_private.admin_user_ids enable row level security;
alter table portfolio_private.admin_auth_config enable row level security;
revoke all on portfolio_private.admin_user_ids, portfolio_private.admin_auth_config from public, anon, authenticated;
create or replace function public.portfolio_is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  id_mode boolean;
begin
  select use_user_ids into id_mode from portfolio_private.admin_auth_config where singleton;
  if id_mode then
    return exists (select 1 from portfolio_private.admin_user_ids where user_id = (select auth.uid()));
  end if;
  return pg_catalog.lower((select auth.jwt()) ->> 'email') in ('ugodesktop@gmail.com','bluezotech@gmail.com');
end;
$$;
revoke all on function public.portfolio_is_admin() from public, anon;
grant execute on function public.portfolio_is_admin() to authenticated;

-- Policy conditions below are mechanically derived from the 31 current admin
-- policies. Public-read clauses and bucket constraints are retained.
alter policy "Admins can add blocks" on public.portfolio_blocks with check ((select public.portfolio_is_admin()));
alter policy "Admins can edit blocks" on public.portfolio_blocks using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Admins can remove blocks" on public.portfolio_blocks using ((select public.portfolio_is_admin()));
alter policy "Admins can see all blocks" on public.portfolio_blocks using (((select public.portfolio_is_admin()) OR published));
alter policy "Approved admins read Bluezo conversations" on public.portfolio_chat_messages using ((select public.portfolio_is_admin()));
alter policy "Approved admins add page edits" on public.portfolio_edits with check ((select public.portfolio_is_admin()));
alter policy "Approved admins remove page edits" on public.portfolio_edits using ((select public.portfolio_is_admin()));
alter policy "Approved admins update page edits" on public.portfolio_edits using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admin emails can read inquiries" on public.portfolio_inquiries using ((select public.portfolio_is_admin()));
alter policy "Approved admin emails can update inquiry status" on public.portfolio_inquiries using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admins add page visibility" on public.portfolio_page_visibility with check ((select public.portfolio_is_admin()));
alter policy "Approved admins update page visibility" on public.portfolio_page_visibility using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admins add pages" on public.portfolio_pages with check ((select public.portfolio_is_admin()));
alter policy "Approved admins see pages" on public.portfolio_pages using (((published AND (deleted_at IS NULL)) OR (select public.portfolio_is_admin())));
alter policy "Approved admins update pages" on public.portfolio_pages using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admins read payment orders" on public.portfolio_payment_orders using ((select public.portfolio_is_admin()));
alter policy "Admins add private product file records" on public.portfolio_product_files with check ((select public.portfolio_is_admin()));
alter policy "Admins see private product file records" on public.portfolio_product_files using ((select public.portfolio_is_admin()));
alter policy "Admins update private product file records" on public.portfolio_product_files using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Admins add products" on public.portfolio_products with check ((select public.portfolio_is_admin()));
alter policy "Admins see all products" on public.portfolio_products using ((published OR (select public.portfolio_is_admin())));
alter policy "Admins update products" on public.portfolio_products using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admins read verified receipts" on public.portfolio_receipts using ((select public.portfolio_is_admin()));
alter policy "Approved admin emails can edit page content" on public.portfolio_sections using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Approved admins update site design" on public.portfolio_site_settings using ((select public.portfolio_is_admin())) with check ((select public.portfolio_is_admin()));
alter policy "Admins read private product files" on storage.objects using (((bucket_id = 'portfolio-products'::text) AND (select public.portfolio_is_admin())));
alter policy "Admins remove private product files" on storage.objects using (((bucket_id = 'portfolio-products'::text) AND (select public.portfolio_is_admin())));
alter policy "Admins upload private product files" on storage.objects with check (((bucket_id = 'portfolio-products'::text) AND (select public.portfolio_is_admin())));
alter policy "Portfolio admins list uploaded images" on storage.objects using (((bucket_id = 'portfolio-media'::text) AND (select public.portfolio_is_admin())));
alter policy "Portfolio admins remove uploaded images" on storage.objects using (((bucket_id = 'portfolio-media'::text) AND (select public.portfolio_is_admin())));
alter policy "Portfolio admins upload public images" on storage.objects with check (((bucket_id = 'portfolio-media'::text) AND (select public.portfolio_is_admin())));
