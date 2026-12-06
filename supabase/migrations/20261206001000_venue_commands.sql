-- Venue onboarding and staff management.

-- Create a venue (and its organization, if the caller does not pick one).
-- The location starts as `pending_review`; it receives no requests until an
-- admin approves the claim and the venue opts in.
create or replace function public.create_venue(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_org_id uuid := nullif(p_payload ->> 'org_id', '')::uuid;
  v_place record;
  v_location_id uuid;
  v_name text := btrim(coalesce(p_payload ->> 'name', ''));
begin
  if not private.is_verified() then
    perform private.fail('email_not_verified');
  end if;
  if length(v_name) < 2 or length(btrim(coalesce(p_payload ->> 'evidence', ''))) < 5
     or length(btrim(coalesce(p_payload ->> 'role_at_venue', ''))) < 2 then
    perform private.fail('invalid_request', 'required');
  end if;

  select p.id, p.lat, p.lng, a.id as area_id, a.time_zone, a.region into v_place
  from public.area_places p join public.service_areas a on a.id = p.service_area_id
  where p.id = nullif(p_payload ->> 'place_id', '')::uuid;
  if not found then
    perform private.fail('invalid_request', 'place');
  end if;

  if v_org_id is null then
    if (select count(*) from public.memberships m where m.user_id = v_uid and m.role = 'owner') >= 5 then
      perform private.fail('too_many_organizations');
    end if;
    insert into public.organizations (name, created_by)
    values (coalesce(nullif(btrim(p_payload ->> 'org_name'), ''), v_name), v_uid)
    returning id into v_org_id;
    insert into public.memberships (org_id, user_id, role, can_confirm, can_manage_billing)
    values (v_org_id, v_uid, 'owner', true, true);
  elsif not private.can_org(v_org_id, 'access') then
    perform private.fail('not_allowed');
  end if;

  if (select count(*) from public.locations l where l.org_id = v_org_id) >= 50 then
    perform private.fail('too_many_locations');
  end if;

  insert into public.locations (
    org_id, name, venue_type, description, address_line, city, region, postal_code,
    service_area_id, place_id, lat, lng, time_zone, phone, website_url, booking_url, booking_system, status
  ) values (
    v_org_id, v_name, coalesce(p_payload ->> 'venue_type', 'restaurant'),
    nullif(btrim(coalesce(p_payload ->> 'description', '')), ''),
    nullif(btrim(coalesce(p_payload ->> 'address_line', '')), ''),
    nullif(btrim(coalesce(p_payload ->> 'city', '')), ''),
    coalesce(nullif(btrim(coalesce(p_payload ->> 'region', '')), ''), v_place.region),
    nullif(btrim(coalesce(p_payload ->> 'postal_code', '')), ''),
    v_place.area_id, v_place.id, v_place.lat, v_place.lng, v_place.time_zone,
    nullif(btrim(coalesce(p_payload ->> 'phone', '')), ''),
    nullif(btrim(coalesce(p_payload ->> 'website_url', '')), ''),
    nullif(btrim(coalesce(p_payload ->> 'booking_url', '')), ''),
    nullif(btrim(coalesce(p_payload ->> 'booking_system', '')), ''),
    'pending_review'
  )
  returning id into v_location_id;

  insert into public.venue_claims (location_id, claimed_by, role_at_venue, evidence, contact_phone)
  values (v_location_id, v_uid, btrim(p_payload ->> 'role_at_venue'), btrim(p_payload ->> 'evidence'),
    nullif(btrim(coalesce(p_payload ->> 'phone', '')), ''));

  perform private.audit('venue', 'venue.create', 'location', v_location_id, null, v_location_id,
    jsonb_build_object('org_id', v_org_id));
  perform private.alert_ops('New venue claim to review', jsonb_build_object('location_id', v_location_id, 'name', v_name),
    'venue_claim:' || v_location_id);

  return jsonb_build_object('org_id', v_org_id, 'location_id', v_location_id);
end;
$$;

-- Move a location to another neighbourhood (updates its coordinates).
create or replace function public.set_location_place(p_location_id uuid, p_place_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_place record;
begin
  perform private.require_location(p_location_id, 'manage');
  select p.id, p.lat, p.lng, p.service_area_id, a.time_zone into v_place
  from public.area_places p join public.service_areas a on a.id = p.service_area_id
  where p.id = p_place_id;
  if not found then
    perform private.fail('invalid_request', 'place');
  end if;
  update public.locations l
  set place_id = v_place.id, lat = v_place.lat, lng = v_place.lng,
      service_area_id = v_place.service_area_id, time_zone = v_place.time_zone
  where l.id = p_location_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------

create or replace function public.invite_member(
  p_org_id uuid,
  p_email text,
  p_role text,
  p_can_confirm boolean,
  p_can_manage_billing boolean,
  p_location_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_org_name text;
begin
  if not private.can_org(p_org_id, 'access') then
    perform private.fail('not_allowed');
  end if;
  if p_role not in ('owner', 'manager', 'sales') or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    perform private.fail('invalid_request', 'invite');
  end if;
  if exists (
    select 1 from public.memberships m join public.profiles pr on pr.id = m.user_id
    where m.org_id = p_org_id and pr.email = v_email
  ) then
    perform private.fail('already_member');
  end if;
  if p_location_ids is not null and exists (
    select 1 from unnest(p_location_ids) x(id)
    where not exists (select 1 from public.locations l where l.id = x.id and l.org_id = p_org_id)
  ) then
    perform private.fail('invalid_request', 'locations');
  end if;

  update public.org_invites i set revoked_at = now()
  where i.org_id = p_org_id and i.email = v_email and i.accepted_at is null and i.revoked_at is null;

  insert into public.org_invites (org_id, email, role, can_confirm, can_manage_billing, all_locations, location_ids, invited_by)
  values (p_org_id, v_email, p_role, coalesce(p_can_confirm, false) or p_role = 'owner',
    coalesce(p_can_manage_billing, false) or p_role = 'owner',
    p_location_ids is null or p_role = 'owner', coalesce(p_location_ids, '{}'), v_uid)
  returning id into v_id;

  select o.name into v_org_name from public.organizations o where o.id = p_org_id;
  perform private.enqueue_email('org_invite', null,
    jsonb_build_object('org_name', v_org_name, 'role', p_role), 'org_invite:' || v_id, true, v_email);
  perform private.audit('venue', 'member.invite', 'org_invite', v_id, null, null,
    jsonb_build_object('org_id', p_org_id, 'role', p_role));
  return v_id;
end;
$$;

create or replace function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.org_invites;
begin
  perform private.require_user();
  select * into i from public.org_invites x where x.id = p_invite_id;
  if not found or not private.can_org(i.org_id, 'access') then
    perform private.fail('not_found');
  end if;
  update public.org_invites x set revoked_at = coalesce(x.revoked_at, now()) where x.id = i.id and x.accepted_at is null;
end;
$$;

-- Join every organization that invited the signed-in user's verified email.
create or replace function public.claim_invites()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_email text;
  i public.org_invites;
  v_membership uuid;
  v_count integer := 0;
begin
  if not private.is_verified() then
    return 0;
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid;

  for i in
    select * from public.org_invites x
    where x.email = v_email and x.accepted_at is null and x.revoked_at is null and x.expires_at > now()
    for update
  loop
    insert into public.memberships (org_id, user_id, role, can_confirm, can_manage_billing, all_locations)
    values (i.org_id, v_uid, i.role, i.can_confirm, i.can_manage_billing, i.all_locations)
    on conflict (org_id, user_id) do nothing
    returning id into v_membership;
    if v_membership is not null and not i.all_locations then
      insert into public.membership_locations (membership_id, location_id)
      select v_membership, l.id from public.locations l where l.id = any (i.location_ids) and l.org_id = i.org_id
      on conflict do nothing;
    end if;
    update public.org_invites x set accepted_at = now() where x.id = i.id;
    perform private.audit('venue', 'member.join', 'organization', i.org_id, null, null, jsonb_build_object('role', i.role));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.update_member(
  p_membership_id uuid,
  p_role text,
  p_can_confirm boolean,
  p_can_manage_billing boolean,
  p_location_ids uuid[] default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.memberships;
begin
  perform private.require_user();
  select * into m from public.memberships x where x.id = p_membership_id for update;
  if not found or not private.can_org(m.org_id, 'access') then
    perform private.fail('not_found');
  end if;
  if p_role not in ('owner', 'manager', 'sales') then
    perform private.fail('invalid_request', 'role');
  end if;
  -- An organization always keeps at least one owner.
  if m.role = 'owner' and p_role <> 'owner'
     and (select count(*) from public.memberships x where x.org_id = m.org_id and x.role = 'owner') <= 1 then
    perform private.fail('last_owner');
  end if;

  update public.memberships x
  set role = p_role,
      can_confirm = coalesce(p_can_confirm, false) or p_role = 'owner',
      can_manage_billing = coalesce(p_can_manage_billing, false) or p_role = 'owner',
      all_locations = p_location_ids is null or p_role = 'owner'
  where x.id = m.id;

  delete from public.membership_locations ml where ml.membership_id = m.id;
  if p_location_ids is not null and p_role <> 'owner' then
    insert into public.membership_locations (membership_id, location_id)
    select m.id, l.id from public.locations l where l.id = any (p_location_ids) and l.org_id = m.org_id;
  end if;
  perform private.audit('venue', 'member.update', 'membership', m.id, null, null,
    jsonb_build_object('org_id', m.org_id, 'role', p_role, 'can_confirm', p_can_confirm, 'can_manage_billing', p_can_manage_billing));
end;
$$;

create or replace function public.remove_member(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  m public.memberships;
begin
  select * into m from public.memberships x where x.id = p_membership_id for update;
  if not found or not (private.can_org(m.org_id, 'access') or m.user_id = v_uid) then
    perform private.fail('not_found');
  end if;
  if m.role = 'owner'
     and (select count(*) from public.memberships x where x.org_id = m.org_id and x.role = 'owner') <= 1 then
    perform private.fail('last_owner');
  end if;
  delete from public.memberships x where x.id = m.id;
  perform private.audit('venue', 'member.remove', 'membership', m.id, null, null, jsonb_build_object('org_id', m.org_id));
end;
$$;

grant execute on function public.create_venue(jsonb) to authenticated;
grant execute on function public.set_location_place(uuid, uuid) to authenticated;
grant execute on function public.invite_member(uuid, text, text, boolean, boolean, uuid[]) to authenticated;
grant execute on function public.revoke_invite(uuid) to authenticated;
grant execute on function public.claim_invites() to authenticated;
grant execute on function public.update_member(uuid, text, boolean, boolean, uuid[]) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
