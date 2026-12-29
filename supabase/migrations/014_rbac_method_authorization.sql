-- Migration 014: API Method-Level Authorization & Anti-Privilege-Escalation Hardening
-- Strictly reuses existing public.roles, public.role_permissions, public.profiles,
-- and private.* helper functions on project thmdfhzcnzjgqqkvzmxb.

-- ---------------------------------------------------------------------------
-- 1. Lock roles & role_permissions writes strictly to Main Admin
--    Prevents non-Main-Admins with userManagement.special from self-escalating
--    or setting is_main_admin = true via direct POST/PUT/PATCH/DELETE calls.
-- ---------------------------------------------------------------------------

drop policy if exists roles_insert on public.roles;
create policy roles_insert on public.roles
  for insert to authenticated
  with check ((select private.is_erp_user()) and (select private.is_main_admin()));

drop policy if exists roles_update on public.roles;
create policy roles_update on public.roles
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.is_main_admin()))
  with check ((select private.is_erp_user()) and (select private.is_main_admin()));

drop policy if exists roles_delete on public.roles;
create policy roles_delete on public.roles
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.is_main_admin()) and (is_system = false));

drop policy if exists role_permissions_write on public.role_permissions;
create policy role_permissions_write on public.role_permissions
  for insert to authenticated
  with check ((select private.is_erp_user()) and (select private.is_main_admin()));

drop policy if exists role_permissions_update on public.role_permissions;
create policy role_permissions_update on public.role_permissions
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.is_main_admin()))
  with check ((select private.is_erp_user()) and (select private.is_main_admin()));

drop policy if exists role_permissions_delete on public.role_permissions;
create policy role_permissions_delete on public.role_permissions
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.is_main_admin()));

-- ---------------------------------------------------------------------------
-- 2. Prevent self-escalation on public.profiles via trigger (defense in depth)
-- ---------------------------------------------------------------------------

create or replace function private.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_is_admin boolean := private.is_main_admin();
  v_new_role_is_admin boolean := false;
  v_old_role_is_admin boolean := false;
begin
  -- Allow trusted server-side / service_role / SQL editor calls where auth.uid() is null
  if v_caller is null then
    return new;
  end if;

  -- Check if target roles are Main Admin
  select coalesce(r.is_main_admin, false) into v_new_role_is_admin
  from public.roles r where r.id = new.role_id;
  select coalesce(r.is_main_admin, false) into v_old_role_is_admin
  from public.roles r where r.id = old.role_id;

  -- Non-Main-Admins may never alter role_id, portal_access, or status on their own profile
  if not v_is_admin then
    if new.id = v_caller and (
      new.role_id is distinct from old.role_id
      or new.portal_access is distinct from old.portal_access
      or new.status is distinct from old.status
    ) then
      raise exception 'Forbidden: users cannot modify their own role, portal access, or status'
        using errcode = '42501';
    end if;

    -- Non-Main-Admins may never assign or modify a Main Admin profile
    if v_new_role_is_admin or v_old_role_is_admin then
      raise exception 'Forbidden: only Main Admin can assign or modify Main Admin accounts'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
create trigger trg_prevent_profile_privilege_escalation
  before update on public.profiles
  for each row execute function private.prevent_profile_privilege_escalation();

-- ---------------------------------------------------------------------------
-- 3. Gate ALL remaining ERP UPDATE/DELETE policies behind private.is_erp_user()
--    Ensures portal_access='salesman' accounts can NEVER mutate ERP tables
--    even if their role grants module permissions for ERP staff.
-- ---------------------------------------------------------------------------

drop policy if exists bank_accounts_insert on public.bank_accounts;
create policy bank_accounts_insert on public.bank_accounts
  for insert to authenticated
  with check ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists bank_accounts_update on public.bank_accounts;
create policy bank_accounts_update on public.bank_accounts
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists bank_accounts_delete on public.bank_accounts;
create policy bank_accounts_delete on public.bank_accounts
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists org_settings_update on public.organization_settings;
create policy org_settings_update on public.organization_settings
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists products_update on public.products;
create policy products_update on public.products
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('products', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('products', 'edit')));

drop policy if exists products_delete on public.products;
create policy products_delete on public.products
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('products', 'delete')));

drop policy if exists product_groups_update on public.product_groups;
create policy product_groups_update on public.product_groups
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('productGroups', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('productGroups', 'edit')));

drop policy if exists product_groups_delete on public.product_groups;
create policy product_groups_delete on public.product_groups
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('productGroups', 'delete')));

drop policy if exists product_subgroups_update on public.product_subgroups;
create policy product_subgroups_update on public.product_subgroups
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('productSubgroups', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('productSubgroups', 'edit')));

drop policy if exists product_subgroups_delete on public.product_subgroups;
create policy product_subgroups_delete on public.product_subgroups
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('productSubgroups', 'delete')));

drop policy if exists suppliers_update on public.suppliers;
create policy suppliers_update on public.suppliers
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('vendors', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('vendors', 'edit')));

drop policy if exists suppliers_delete on public.suppliers;
create policy suppliers_delete on public.suppliers
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('vendors', 'delete')));

drop policy if exists sgp_update on public.surgical_guide_products;
create policy sgp_update on public.surgical_guide_products
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('surgicalGuideProducts', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('surgicalGuideProducts', 'edit')));

drop policy if exists sgp_delete on public.surgical_guide_products;
create policy sgp_delete on public.surgical_guide_products
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('surgicalGuideProducts', 'delete')));

drop policy if exists warehouses_update on public.warehouses;
create policy warehouses_update on public.warehouses
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists warehouses_delete on public.warehouses;
create policy warehouses_delete on public.warehouses
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('settings', 'edit')));

drop policy if exists credit_notes_update on public.credit_notes;
create policy credit_notes_update on public.credit_notes
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('creditNotes', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('creditNotes', 'edit')));

drop policy if exists credit_notes_delete on public.credit_notes;
create policy credit_notes_delete on public.credit_notes
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('creditNotes', 'delete')));

drop policy if exists debit_notes_update on public.debit_notes;
create policy debit_notes_update on public.debit_notes
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('debitNotes', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('debitNotes', 'edit')));

drop policy if exists debit_notes_delete on public.debit_notes;
create policy debit_notes_delete on public.debit_notes
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('debitNotes', 'delete')));

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (
    (select private.is_erp_user())
    and (
      (select private.is_main_admin())
      or (select private.has_permission('userRoles', 'special'))
    )
  )
  with check (
    (select private.is_erp_user())
    and (
      (select private.is_main_admin())
      or (select private.has_permission('userRoles', 'special'))
    )
  );
