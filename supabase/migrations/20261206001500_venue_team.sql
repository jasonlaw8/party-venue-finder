-- The staff list for one venue business. Colleagues' profiles are not readable
-- directly (row-level security hides other people's profiles), so owners get
-- names and emails through this function instead.
create or replace function public.venue_team(p_org_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  if not private.can_org(p_org_id, 'access') then
    perform private.fail('not_allowed');
  end if;
  return jsonb_build_object(
    'org', (select jsonb_build_object('id', o.id, 'name', o.name, 'status', o.status) from public.organizations o where o.id = p_org_id),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by l.name)
      from public.locations l where l.org_id = p_org_id
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'membership_id', m.id, 'user_id', m.user_id, 'is_me', m.user_id = v_uid,
        'email', pr.email, 'full_name', pr.full_name, 'role', m.role,
        'can_confirm', m.role = 'owner' or m.can_confirm,
        'can_manage_billing', m.role = 'owner' or m.can_manage_billing,
        'all_locations', m.all_locations or m.role = 'owner',
        'location_ids', coalesce((
          select jsonb_agg(ml.location_id) from public.membership_locations ml where ml.membership_id = m.id
        ), '[]'::jsonb),
        'joined_at', m.created_at
      ) order by (m.role = 'owner') desc, pr.email)
      from public.memberships m join public.profiles pr on pr.id = m.user_id
      where m.org_id = p_org_id
    ), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'email', i.email, 'role', i.role, 'can_confirm', i.can_confirm,
        'can_manage_billing', i.can_manage_billing, 'all_locations', i.all_locations,
        'location_ids', to_jsonb(i.location_ids), 'created_at', i.created_at, 'expires_at', i.expires_at
      ) order by i.created_at desc)
      from public.org_invites i
      where i.org_id = p_org_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.venue_team(uuid) from public, anon;
grant execute on function public.venue_team(uuid) to authenticated;
