-- Row-level security. Every table is locked down; the policies below are the
-- only way rows become visible. State changes go through command functions
-- (later migrations), not through direct table writes, except for simple
-- venue settings.

-- ---------------------------------------------------------------------------
-- Visibility helpers (security definer so policies never recurse)
-- ---------------------------------------------------------------------------

create or replace function private.owns_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.requests r where r.id = p_request_id and r.organizer_id = auth.uid());
$$;

create or replace function private.can_see_proposal(p_proposal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.proposals p
    where p.id = p_proposal_id
      and (
        (p.status <> 'voided' and private.owns_request(p.request_id))
        or private.can_location(p.location_id, 'view')
      )
  );
$$;

create or replace function private.can_see_version(p_version_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.proposal_versions v
    where v.id = p_version_id and private.can_see_proposal(v.proposal_id)
  );
$$;

create or replace function private.can_see_thread(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.threads t
    where t.id = p_thread_id
      and (private.owns_request(t.request_id) or private.can_location(t.location_id, 'view'))
  );
$$;

create or replace function private.can_see_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.id = p_booking_id
      and (b.organizer_id = auth.uid() or private.can_location(b.location_id, 'view'))
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_settings enable row level security;
alter table public.service_areas enable row level security;
alter table public.area_places enable row level security;
alter table public.waitlist enable row level security;
alter table public.audit_events enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_locations enable row level security;
alter table public.org_invites enable row level security;
alter table public.locations enable row level security;
alter table public.venue_claims enable row level security;
alter table public.spaces enable row level security;
alter table public.service_windows enable row level security;
alter table public.blackouts enable row level security;
alter table public.offer_templates enable row level security;
alter table public.requests enable row level security;
alter table public.request_revisions enable row level security;
alter table public.request_date_options enable row level security;
alter table public.invitations enable row level security;
alter table public.match_log enable row level security;
alter table public.proposals enable row level security;
alter table public.proposal_versions enable row level security;
alter table public.proposal_price_lines enable row level security;
alter table public.threads enable row level security;
alter table public.messages enable row level security;
alter table public.attachments enable row level security;
alter table public.selections enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_changes enable row level security;
alter table public.shares enable row level security;
alter table public.jobs enable row level security;
alter table public.outbox enable row level security;
alter table public.delivery_attempts enable row level security;
alter table public.email_suppressions enable row level security;
alter table public.usage_ledger enable row level security;
alter table public.billing_events enable row level security;
alter table public.reconciliation_items enable row level security;
alter table private.app_secrets enable row level security;

-- ---------------------------------------------------------------------------
-- Table privileges (RLS still filters every row)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on public.service_areas, public.area_places to anon, authenticated;

grant select on
  public.profiles, public.platform_admins, public.platform_settings,
  public.organizations, public.memberships, public.membership_locations, public.org_invites,
  public.locations, public.venue_claims, public.spaces, public.service_windows, public.blackouts,
  public.offer_templates, public.requests, public.request_revisions, public.request_date_options,
  public.invitations, public.match_log, public.proposals, public.proposal_versions,
  public.proposal_price_lines, public.threads, public.messages, public.attachments,
  public.selections, public.bookings, public.booking_changes,
  public.jobs, public.outbox, public.delivery_attempts, public.email_suppressions,
  public.usage_ledger, public.billing_events, public.reconciliation_items, public.audit_events,
  public.waitlist
to authenticated;

-- Share links: the token hash is never readable.
grant select (id, request_id, label, created_by, created_at, expires_at, revoked_at, last_viewed_at, view_count)
  on public.shares to authenticated;

-- Simple settings the owner of the row may edit directly.
grant update (full_name, phone, notification_prefs) on public.profiles to authenticated;
grant update (
  name, description, address_line, city, region, postal_code, phone, website_url, booking_url,
  booking_system, min_notice_hours, age_policy, features, default_cancellation_terms, opted_in
) on public.locations to authenticated;
grant insert, update, delete on public.spaces, public.service_windows, public.blackouts, public.offer_templates to authenticated;
grant update (notify_opportunities) on public.memberships to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- Reference data
create policy service_areas_read on public.service_areas for select to anon, authenticated using (true);
create policy area_places_read on public.area_places for select to anon, authenticated using (true);
create policy platform_settings_read on public.platform_settings for select to authenticated using (true);

-- Profiles
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy platform_admins_read on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- Venue organizations and staff
create policy organizations_read on public.organizations for select to authenticated
  using (private.can_org(id, 'view') or private.is_admin());

create policy memberships_read on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.can_org(org_id, 'manage') or private.is_admin());
create policy memberships_update_own on public.memberships for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy membership_locations_read on public.membership_locations for select to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id and (m.user_id = (select auth.uid()) or private.can_org(m.org_id, 'manage'))
    ) or private.is_admin()
  );

create policy org_invites_read on public.org_invites for select to authenticated
  using (private.can_org(org_id, 'access') or private.is_admin());

create policy locations_read on public.locations for select to authenticated
  using (private.can_location(id, 'view') or private.is_admin());
create policy locations_update on public.locations for update to authenticated
  using (private.can_location(id, 'manage')) with check (private.can_location(id, 'manage'));

create policy venue_claims_read on public.venue_claims for select to authenticated
  using (claimed_by = (select auth.uid()) or private.can_location(location_id, 'manage') or private.is_admin());

create policy spaces_read on public.spaces for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());
create policy spaces_insert on public.spaces for insert to authenticated
  with check (private.can_location(location_id, 'manage'));
create policy spaces_update on public.spaces for update to authenticated
  using (private.can_location(location_id, 'manage')) with check (private.can_location(location_id, 'manage'));
create policy spaces_delete on public.spaces for delete to authenticated
  using (private.can_location(location_id, 'manage'));

create policy service_windows_read on public.service_windows for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());
create policy service_windows_insert on public.service_windows for insert to authenticated
  with check (private.can_location(location_id, 'manage'));
create policy service_windows_update on public.service_windows for update to authenticated
  using (private.can_location(location_id, 'manage')) with check (private.can_location(location_id, 'manage'));
create policy service_windows_delete on public.service_windows for delete to authenticated
  using (private.can_location(location_id, 'manage'));

create policy blackouts_read on public.blackouts for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());
create policy blackouts_insert on public.blackouts for insert to authenticated
  with check (private.can_location(location_id, 'manage'));
create policy blackouts_update on public.blackouts for update to authenticated
  using (private.can_location(location_id, 'manage')) with check (private.can_location(location_id, 'manage'));
create policy blackouts_delete on public.blackouts for delete to authenticated
  using (private.can_location(location_id, 'manage'));

create policy offer_templates_read on public.offer_templates for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());
create policy offer_templates_insert on public.offer_templates for insert to authenticated
  with check (private.can_location(location_id, 'propose') and created_by = (select auth.uid()));
create policy offer_templates_update on public.offer_templates for update to authenticated
  using (private.can_location(location_id, 'propose')) with check (private.can_location(location_id, 'propose'));
create policy offer_templates_delete on public.offer_templates for delete to authenticated
  using (private.can_location(location_id, 'manage'));

-- Requests: the organizer's own records only. Venues never read these tables;
-- they receive an anonymous brief through `venue_opportunity()`.
create policy requests_read on public.requests for select to authenticated
  using (organizer_id = (select auth.uid()) or private.is_admin());
create policy request_revisions_read on public.request_revisions for select to authenticated
  using (private.owns_request(request_id) or private.is_admin());
create policy request_date_options_read on public.request_date_options for select to authenticated
  using (private.owns_request(request_id) or private.is_admin());

create policy invitations_read on public.invitations for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());
create policy match_log_read on public.match_log for select to authenticated
  using (private.is_admin());

-- Proposals: the organizer of the request and the venue that wrote it.
create policy proposals_read on public.proposals for select to authenticated
  using (
    (status <> 'voided' and private.owns_request(request_id))
    or private.can_location(location_id, 'view')
    or private.is_admin()
  );
create policy proposal_versions_read on public.proposal_versions for select to authenticated
  using (private.can_see_proposal(proposal_id) or private.is_admin());
create policy proposal_price_lines_read on public.proposal_price_lines for select to authenticated
  using (private.can_see_version(version_id) or private.is_admin());

create policy threads_read on public.threads for select to authenticated
  using (private.owns_request(request_id) or private.can_location(location_id, 'view') or private.is_admin());
create policy messages_read on public.messages for select to authenticated
  using (private.can_see_thread(thread_id) or private.is_admin());

create policy attachments_read on public.attachments for select to authenticated
  using (
    private.can_location(location_id, 'view')
    or (proposal_id is not null and private.can_see_proposal(proposal_id))
    or private.is_admin()
  );

create policy selections_read on public.selections for select to authenticated
  using (organizer_id = (select auth.uid()) or private.can_see_proposal(proposal_id) or private.is_admin());
create policy bookings_read on public.bookings for select to authenticated
  using (organizer_id = (select auth.uid()) or private.can_location(location_id, 'view') or private.is_admin());
create policy booking_changes_read on public.booking_changes for select to authenticated
  using (private.can_see_booking(booking_id) or private.is_admin());

create policy shares_read on public.shares for select to authenticated
  using (private.owns_request(request_id) or private.is_admin());

create policy usage_ledger_read on public.usage_ledger for select to authenticated
  using (private.can_location(location_id, 'view') or private.is_admin());

-- Staff-only operational tables
create policy jobs_admin on public.jobs for select to authenticated using (private.is_admin());
create policy outbox_admin on public.outbox for select to authenticated using (private.is_admin());
create policy delivery_attempts_admin on public.delivery_attempts for select to authenticated using (private.is_admin());
create policy email_suppressions_admin on public.email_suppressions for select to authenticated using (private.is_admin());
create policy billing_events_admin on public.billing_events for select to authenticated using (private.is_admin());
create policy reconciliation_items_admin on public.reconciliation_items for select to authenticated using (private.is_admin());
create policy audit_events_admin on public.audit_events for select to authenticated using (private.is_admin());
create policy waitlist_admin on public.waitlist for select to authenticated using (private.is_admin());

-- ---------------------------------------------------------------------------
-- Storage: private `attachments` bucket, files stored as <location_id>/<name>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.attachment_location(p_object_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return split_part(p_object_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy attachments_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and private.can_location(private.attachment_location(name), 'propose'));

create policy attachments_objects_read on storage.objects for select to authenticated
  using (
    bucket_id = 'attachments' and (
      private.can_location(private.attachment_location(name), 'view')
      or exists (
        select 1 from public.attachments a
        where a.storage_path = name and a.proposal_id is not null and private.can_see_proposal(a.proposal_id)
      )
    )
  );

create policy attachments_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and private.can_location(private.attachment_location(name), 'propose'));

-- Row-level security policies and check constraints run these helpers as the
-- signed-in user, so they need execute. Every other private function stays
-- callable only from inside the security-definer commands.
grant execute on function
  private.is_admin(),
  private.can_location(uuid, text),
  private.can_org(uuid, text),
  private.owns_request(uuid),
  private.can_see_proposal(uuid),
  private.can_see_version(uuid),
  private.can_see_thread(uuid),
  private.can_see_booking(uuid),
  private.attachment_location(text),
  private.is_safe_url(text)
to authenticated;
