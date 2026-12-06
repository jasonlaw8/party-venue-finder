-- Erasing a person's data when they ask (the privacy notice promises this).
--
-- Bookings, offers and audit history are business records that other people
-- rely on, so the account row is kept but emptied: the email address becomes
-- an unusable placeholder, the name, phone number and free-text notes are
-- removed, sign-in is blocked, and nothing more is emailed.
--
-- It refuses while the person still has a live event, because an organizer
-- or a venue would be left without the other side's contact details.

create or replace function public.admin_erase_user(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := private.require_admin();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_uid uuid;
  v_placeholder text;
  v_org record;
  v_requests integer := 0;
  v_messages integer := 0;
begin
  select u.id into v_uid from auth.users u where lower(u.email) = v_email;
  if v_uid is null then
    perform private.fail('not_found', 'No account uses that email address.');
  end if;
  if v_uid = v_admin or exists (select 1 from public.platform_admins a where a.user_id = v_uid) then
    perform private.fail('erase_admin', 'Remove this person from the admins first.');
  end if;

  -- As an organizer: nothing may still be in progress.
  if exists (select 1 from public.requests r where r.organizer_id = v_uid and r.status in ('open', 'selected', 'booked')) then
    perform private.fail('erase_active_events', 'organizer');
  end if;

  -- As venue staff: a team must not be left without an owner.
  for v_org in
    select m.org_id, m.role,
           (select count(*) from public.memberships x where x.org_id = m.org_id and x.user_id <> v_uid) as others,
           (select count(*) from public.memberships x where x.org_id = m.org_id and x.user_id <> v_uid and x.role = 'owner') as other_owners
    from public.memberships m
    where m.user_id = v_uid
  loop
    if v_org.role = 'owner' and v_org.other_owners = 0 then
      if v_org.others > 0 then
        perform private.fail('erase_sole_owner', 'Make another team member an owner first.');
      end if;
      if exists (
        select 1 from public.bookings b
        join public.locations l on l.id = b.location_id
        where l.org_id = v_org.org_id and b.status = 'confirmed' and b.starts_at > now()
      ) or exists (
        select 1 from public.selections s
        join public.proposals p on p.id = s.proposal_id
        join public.locations l on l.id = p.location_id
        where l.org_id = v_org.org_id and s.status = 'pending'
      ) then
        perform private.fail('erase_active_events', 'venue');
      end if;
      -- Nobody is left to answer for this venue: stop sending it requests.
      update public.organizations o set status = 'suspended' where o.id = v_org.org_id;
      perform private.audit('admin', 'org.suspended', 'organization', v_org.org_id, null, null, jsonb_build_object('note', 'Owner account erased'));
    end if;
  end loop;
  delete from public.memberships m where m.user_id = v_uid;
  delete from public.org_invites i where i.email = v_email and i.accepted_at is null;

  -- Free text and contact details the person typed.
  update public.requests r
     set notes = null, dietary_notes = null, activity_notes = null, flexibility_note = null
   where r.organizer_id = v_uid;
  get diagnostics v_requests = row_count;
  update public.selections s set contact_name = 'Deleted user', contact_phone = null where s.organizer_id = v_uid;
  update public.messages m set body = '[Removed at the sender''s request]' where m.sender_id = v_uid;
  get diagnostics v_messages = row_count;
  update public.shares s set revoked_at = now() where s.created_by = v_uid and s.revoked_at is null;

  -- Email: nothing more goes out, and the address is not kept.
  v_placeholder := 'erased-' || v_uid::text || '@erased.invalid';
  update public.outbox o
     set status = case when o.status in ('pending', 'failed', 'sending') then 'suppressed' else o.status end,
         recipient_email = v_placeholder
   where o.recipient_user_id = v_uid or lower(o.recipient_email) = v_email;
  delete from public.waitlist w where lower(w.email) = v_email;
  delete from public.email_suppressions s where s.email = v_email;

  -- The account itself: no name, no address, no way to sign in.
  delete from auth.sessions s where s.user_id = v_uid;
  delete from auth.identities i where i.user_id = v_uid;
  update auth.users u
     set email = v_placeholder,
         phone = null,
         raw_user_meta_data = '{}'::jsonb,
         banned_until = timestamptz '2999-12-31 00:00:00+00'
   where u.id = v_uid;
  update public.profiles p
     set email = v_placeholder, full_name = null, phone = null,
         notification_prefs = '{"opportunities": "off", "messages": "off"}'::jsonb
   where p.id = v_uid;

  perform private.audit('admin', 'user.erased', 'user', v_uid, null, null,
    jsonb_build_object('requests', v_requests, 'messages', v_messages));
  return jsonb_build_object('user_id', v_uid, 'requests', v_requests, 'messages', v_messages);
end;
$$;

revoke all on function public.admin_erase_user(text) from public, anon;
grant execute on function public.admin_erase_user(text) to authenticated;
