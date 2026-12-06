-- Who is looking: used by the site header and the account page.
create or replace function public.viewer()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'email', p.email,
    'full_name', p.full_name,
    'phone', p.phone,
    'notification_prefs', p.notification_prefs,
    'email_verified', private.is_verified(),
    'is_admin', private.is_admin(),
    'has_venue', exists (select 1 from public.memberships m where m.user_id = p.id),
    'pending_invites', (
      select count(*) from public.org_invites i
      where i.email = p.email and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    )
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

grant execute on function public.viewer() to authenticated;
