-- Read models: the JSON each screen needs, with only the fields that viewer
-- is allowed to see.

create or replace function public.public_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'billing_mode', s.billing_mode,
    'free_proposals_per_period', s.free_proposals_per_period,
    'subscription_price_cents', s.subscription_price_cents,
    'max_offers', s.max_offers,
    'wave_size', s.wave_size,
    'response_window_hours', s.response_window_hours,
    'support_email', s.support_email,
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'slug', a.slug, 'name', a.name, 'region', a.region, 'time_zone', a.time_zone,
        'accepting_requests', a.accepting_requests,
        'places', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.position, p.name)
          from public.area_places p where p.service_area_id = a.id
        ), '[]'::jsonb)
      ) order by a.name)
      from public.service_areas a where a.is_public
    ), '[]'::jsonb)
  )
  from public.platform_settings s where s.id;
$$;

-- ---------------------------------------------------------------------------
-- Offer projection
-- ---------------------------------------------------------------------------

-- How an offer measures up against the brief. A must-have is only "confirmed"
-- when the venue's facts say yes or the venue verified it on this version.
create or replace function private.offer_fit(r public.requests, v public.proposal_versions, l public.locations)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'must_haves', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', q.value ->> 'key',
        'confirmed', coalesce((v.verified_requirements ->> (q.value ->> 'key'))::boolean, false)
          or private.feature_state(l.features, coalesce((select s.features from public.spaces s where s.id = v.space_id), '{}'::jsonb), q.value ->> 'key') = 'yes'
      ))
      from jsonb_array_elements(r.requirements) q where q.value ->> 'level' = 'must'
    ), '[]'::jsonb),
    'preferences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', q.value ->> 'key',
        'met', coalesce((v.verified_requirements ->> (q.value ->> 'key'))::boolean, false)
          or private.feature_state(l.features, coalesce((select s.features from public.spaces s where s.id = v.space_id), '{}'::jsonb), q.value ->> 'key') = 'yes'
      ))
      from jsonb_array_elements(r.requirements) q where q.value ->> 'level' = 'prefer'
    ), '[]'::jsonb),
    'privacy_met', case r.privacy
      when 'private_room' then v.space_kind in ('private_room', 'full_venue')
      when 'semi_private' then v.space_kind in ('semi_private', 'private_room', 'full_venue')
      else true end,
    'privacy_required', r.privacy_required,
    'minors_confirmed', (not r.includes_minors) or l.age_policy = 'all_ages'
      or coalesce((v.verified_requirements ->> 'minors_at_event_time')::boolean, false),
    'covers_headcount', v.headcount_min <= r.headcount_min and v.headcount_max >= r.headcount_max,
    'is_alternative_date', v.is_alternative_date,
    'written_for_current_brief', v.request_revision_no = r.revision_no
  );
$$;

create or replace function private.version_json(v public.proposal_versions, p_include_handoff boolean)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', v.id, 'version_no', v.version_no, 'request_revision_no', v.request_revision_no,
    'space_id', v.space_id, 'space_name', v.space_name, 'space_kind', v.space_kind,
    'date_option_id', v.date_option_id, 'is_alternative_date', v.is_alternative_date,
    'local_date', v.local_date, 'start_time', to_char(v.start_time, 'HH24:MI'), 'end_time', to_char(v.end_time, 'HH24:MI'),
    'time_zone', v.time_zone, 'starts_at', v.starts_at, 'ends_at', v.ends_at,
    'headcount_min', v.headcount_min, 'headcount_max', v.headcount_max, 'headcount_basis', v.headcount_basis,
    'price_type', v.price_type, 'quote', v.quote, 'total_cents', v.total_cents, 'due_now_cents', v.due_now_cents,
    'payer', v.payer, 'seating', v.seating, 'service_style', v.service_style, 'inclusions', v.inclusions,
    'bar_rules', v.bar_rules, 'check_rules', v.check_rules, 'guarantee', v.guarantee,
    'cancellation_terms', v.cancellation_terms, 'venue_note', v.venue_note, 'links', v.links,
    'verified_requirements', v.verified_requirements,
    'availability_status', v.availability_status, 'availability_as_of', v.availability_as_of, 'hold_until', v.hold_until,
    'expires_at', v.expires_at, 'final_headcount_days', v.final_headcount_days, 'published_at', v.published_at
  ) || case when p_include_handoff then jsonb_build_object(
    'handoff_url', v.handoff_url, 'handoff_instructions', v.handoff_instructions,
    'event_contact_name', v.event_contact_name, 'event_contact_phone', v.event_contact_phone
  ) else '{}'::jsonb end;
$$;

-- p_viewer: 'organizer' | 'venue' | 'guest'
create or replace function private.offer_json(p public.proposals, r public.requests, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'proposal_id', p.id,
    'label', p.label,
    'status', p.status,
    'status_reason', case when p_viewer = 'guest' then null else p.status_reason end,
    'needs_reconfirmation', p.needs_reconfirmation,
    'is_expired', v.expires_at <= now(),
    'created_at', p.created_at,
    'location', jsonb_build_object(
      'id', l.id, 'name', l.name, 'venue_type', l.venue_type, 'city', l.city,
      'area', (select ap.name from public.area_places ap where ap.id = l.place_id),
      'description', l.description, 'website_url', l.website_url
    ) || case when p.status in ('selected', 'booked') and p_viewer = 'organizer' then jsonb_build_object(
      'address', concat_ws(', ', l.address_line, l.city, l.region, l.postal_code), 'phone', l.phone
    ) else '{}'::jsonb end,
    -- The hand-off link and event contact appear only once this offer is chosen.
    'version', private.version_json(v, p_viewer = 'venue' or (p_viewer = 'organizer' and p.status in ('selected', 'booked'))),
    'fit', private.offer_fit(r, v, l),
    'attachments', case when p_viewer = 'guest' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'file_name', a.file_name, 'mime_type', a.mime_type, 'size_bytes', a.size_bytes)
        order by a.created_at)
      from public.attachments a where a.proposal_id = p.id
    ), '[]'::jsonb) end
  )
  from public.proposal_versions v, public.locations l
  where v.id = p.current_version_id and l.id = p.location_id;
$$;

create or replace function private.booking_json(b public.bookings)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'reference', b.reference, 'status', b.status, 'request_id', b.request_id,
    'proposal_id', b.proposal_id, 'location_id', b.location_id,
    'headcount', b.headcount, 'starts_at', b.starts_at, 'ends_at', b.ends_at, 'total_cents', b.total_cents,
    'change_seq', b.change_seq, 'terms', b.terms_snapshot, 'final_headcount_due_at', b.final_headcount_due_at,
    'venue_reference', b.venue_reference, 'confirmed_at', b.confirmed_at,
    'deposit_status', b.deposit_status, 'payment_verification', b.payment_verification, 'payment_note', b.payment_note,
    'cancelled_at', b.cancelled_at, 'cancelled_by_role', b.cancelled_by_role, 'cancel_reason', b.cancel_reason,
    'refund_status', b.refund_status, 'refund_note', b.refund_note, 'outcome_recorded_at', b.outcome_recorded_at,
    'time_zone', b.terms_snapshot ->> 'time_zone',
    'changes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'seq', c.seq, 'proposed_by_role', c.proposed_by_role, 'new_headcount', c.new_headcount,
        'new_local_date', c.new_local_date, 'new_start_time', to_char(c.new_start_time, 'HH24:MI'),
        'new_end_time', to_char(c.new_end_time, 'HH24:MI'), 'new_total_cents', c.new_total_cents,
        'note', c.note, 'status', c.status, 'created_at', c.created_at, 'responded_at', c.responded_at
      ) order by c.seq)
      from public.booking_changes c where c.booking_id = b.id
    ), '[]'::jsonb)
  );
$$;

create or replace function private.thread_json(p_request_id uuid, p_location_id uuid, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'thread_id', t.id,
    'location_id', t.location_id,
    'venue_name', (select l.name from public.locations l where l.id = t.location_id),
    'unread', (
      select count(*) from public.messages m
      where m.thread_id = t.id and m.sender_role <> p_viewer
        and m.created_at > coalesce(case when p_viewer = 'organizer' then t.organizer_read_at else t.venue_read_at end, '-infinity')
    ),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'sender_role', m.sender_role, 'body', m.body, 'created_at', m.created_at)
        order by m.created_at, m.id)
      from public.messages m where m.thread_id = t.id
    ), '[]'::jsonb)
  )
  from public.threads t
  where t.request_id = p_request_id and t.location_id = p_location_id;
$$;

-- ---------------------------------------------------------------------------
-- Organizer
-- ---------------------------------------------------------------------------

create or replace function public.organizer_requests()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item order by x.sort_at desc), '[]'::jsonb)
  from (
    select r.created_at as sort_at, jsonb_build_object(
      'id', r.id, 'occasion', r.occasion, 'status', r.status, 'kind', r.kind, 'area_label', r.area_label,
      'headcount_min', r.headcount_min, 'headcount_max', r.headcount_max, 'time_zone', r.time_zone,
      'response_deadline_at', r.response_deadline_at, 'published_at', r.published_at,
      'first_date', (select min(o.starts_at) from public.request_date_options o where o.request_id = r.id and o.removed_at is null),
      'offers', (select count(*) from public.proposals p where p.request_id = r.id and p.status in ('submitted', 'selected', 'booked')),
      'unread', (
        select count(*) from public.threads t join public.messages m on m.thread_id = t.id
        where t.request_id = r.id and m.sender_role = 'venue' and m.created_at > coalesce(t.organizer_read_at, '-infinity')
      ),
      'booking_reference', (select b.reference from public.bookings b where b.request_id = r.id and b.status <> 'cancelled' limit 1)
    ) as item
    from public.requests r
    where r.organizer_id = auth.uid()
  ) x;
$$;

create or replace function public.organizer_request(p_request_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.requests;
  v_result jsonb;
begin
  perform private.require_user();
  select * into r from public.requests q where q.id = p_request_id and q.organizer_id = auth.uid();
  if not found then
    perform private.fail('not_found');
  end if;

  select jsonb_build_object(
    'request', private.brief_json(r) || jsonb_build_object(
      'closed_reason', r.closed_reason, 'closed_at', r.closed_at, 'waves_sent', r.waves_sent,
      'accepting_offers', r.status = 'open' and r.response_deadline_at > now()
    ),
    'max_offers', (private.settings()).max_offers,
    'offers', coalesce((
      select jsonb_agg(private.offer_json(p, r, 'organizer') || jsonb_build_object(
          'thread', private.thread_json(r.id, p.location_id, 'organizer'))
        order by case p.status when 'booked' then 0 when 'selected' then 1 when 'submitted' then 2 else 3 end, p.created_at)
      from public.proposals p where p.request_id = r.id and p.status <> 'voided'
    ), '[]'::jsonb),
    -- Questions from venues that have not (yet) made an offer.
    'questions', coalesce((
      select jsonb_agg(private.thread_json(r.id, t.location_id, 'organizer') order by t.created_at)
      from public.threads t
      where t.request_id = r.id
        and not exists (select 1 from public.proposals p where p.request_id = r.id and p.location_id = t.location_id and p.status <> 'voided')
    ), '[]'::jsonb),
    'selection', (
      select jsonb_build_object('id', s.id, 'status', s.status, 'proposal_id', s.proposal_id, 'version_id', s.version_id,
        'confirm_by', s.confirm_by, 'created_at', s.created_at, 'resolution_reason', s.resolution_reason)
      from public.selections s where s.request_id = r.id order by s.created_at desc limit 1
    ),
    'booking', (
      select private.booking_json(b) from public.bookings b where b.request_id = r.id order by b.created_at desc limit 1
    ),
    'matching', jsonb_build_object(
      'waves_sent', r.waves_sent,
      'invited', (select count(*) from public.invitations i where i.request_id = r.id),
      'working', (select count(*) from public.invitations i where i.request_id = r.id and i.status in ('invited', 'viewed', 'snoozed')),
      'passed', (select count(*) from public.invitations i where i.request_id = r.id and i.status = 'passed'),
      'evaluated', (select count(distinct m.location_id) from public.match_log m where m.request_id = r.id),
      -- Which constraints kept venues out, most common first (latest wave).
      'exclusions', coalesce((
        select jsonb_agg(jsonb_build_object('reason', x.reason, 'venues', x.venues) order by x.venues desc, x.reason)
        from (
          select e.reason, count(distinct m.location_id) as venues
          from public.match_log m
          cross join lateral jsonb_array_elements_text(m.exclusions) as e(reason)
          where m.request_id = r.id and not m.eligible
            and m.wave = (select max(m2.wave) from public.match_log m2 where m2.request_id = r.id)
          group by e.reason
        ) x
      ), '[]'::jsonb)
    ),
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'created_at', s.created_at, 'expires_at', s.expires_at,
        'revoked_at', s.revoked_at, 'view_count', s.view_count, 'active', s.revoked_at is null and s.expires_at > now())
        order by s.created_at desc)
      from public.shares s where s.request_id = r.id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- The read-only shortlist behind a share link. Returns NULL for a wrong,
-- expired or revoked token (the page shows one generic "link not active").
create or replace function public.shared_shortlist(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shares;
  r public.requests;
begin
  if p_token is null or length(p_token) < 20 then
    return null;
  end if;
  select * into s from public.shares x where x.token_hash = private.sha256_hex(p_token);
  if not found or s.revoked_at is not null or s.expires_at <= now() then
    return null;
  end if;
  select * into r from public.requests q where q.id = s.request_id;
  update public.shares x set view_count = x.view_count + 1, last_viewed_at = now() where x.id = s.id;

  return jsonb_build_object(
    'label', s.label,
    'expires_at', s.expires_at,
    'request', jsonb_build_object(
      'occasion', r.occasion, 'status', r.status, 'kind', r.kind, 'area_label', r.area_label, 'time_zone', r.time_zone,
      'headcount_min', r.headcount_min, 'headcount_max', r.headcount_max, 'duration_minutes', r.duration_minutes,
      'budget_type', r.budget_type, 'budget_cents', r.budget_cents, 'budget_strict', r.budget_strict, 'payer', r.payer,
      'privacy', r.privacy, 'privacy_required', r.privacy_required, 'requirements', r.requirements,
      'date_options', (private.brief_json(r)) -> 'date_options'
    ),
    'offers', coalesce((
      select jsonb_agg(private.offer_json(p, r, 'guest') order by p.created_at)
      from public.proposals p where p.request_id = r.id and p.status in ('submitted', 'selected', 'booked')
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Venue
-- ---------------------------------------------------------------------------

create or replace function public.venue_home()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_joined integer;
begin
  -- Accept any staff invitations addressed to this verified email first.
  v_joined := public.claim_invites();

  return jsonb_build_object(
    'joined', v_joined,
    'billing_mode', (private.settings()).billing_mode,
    'organizations', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'status', o.status, 'role', m.role,
        'can_confirm', m.role = 'owner' or m.can_confirm, 'can_manage_billing', m.role = 'owner' or m.can_manage_billing,
        'membership_id', m.id, 'notify_opportunities', m.notify_opportunities) order by o.name)
      from public.memberships m join public.organizations o on o.id = m.org_id
      where m.user_id = v_uid
    ), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'org_id', l.org_id, 'name', l.name, 'status', l.status, 'opted_in', l.opted_in,
        'status_note', l.status_note, 'venue_type', l.venue_type, 'live', private.location_is_live(l),
        'spaces', (select count(*) from public.spaces s where s.location_id = l.id and s.active),
        'open_invitations', (
          select count(*) from public.invitations i join public.requests r on r.id = i.request_id
          where i.location_id = l.id and i.status in ('invited', 'viewed') and r.status = 'open' and r.response_deadline_at > now()),
        'awaiting_confirmation', (
          select count(*) from public.selections s join public.proposals p on p.id = s.proposal_id
          where p.location_id = l.id and s.status = 'pending'),
        'upcoming_bookings', (
          select count(*) from public.bookings b where b.location_id = l.id and b.status = 'confirmed' and b.ends_at > now()),
        'can', jsonb_build_object(
          'propose', private.can_location(l.id, 'propose'), 'manage', private.can_location(l.id, 'manage'),
          'confirm', private.can_location(l.id, 'confirm'), 'billing', private.can_location(l.id, 'billing'),
          'access', private.can_location(l.id, 'access'))
      ) order by l.name)
      from public.locations l where private.can_location(l.id, 'view')
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function private.offer_slots(p_request_id uuid, p_location_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'max', (private.settings()).max_offers,
    'taken', private.live_offer_count(p_request_id),
    'mine', exists (
      select 1 from public.proposals p
      where p.request_id = p_request_id and p.location_id = p_location_id and p.status in ('submitted', 'selected', 'booked'))
  );
$$;

create or replace function public.venue_inbox(p_location_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_location(p_location_id, 'view');
  select coalesce(jsonb_agg(x.item order by x.sort_group, x.deadline), '[]'::jsonb) into v_result
  from (
    select
      case
        when i.status in ('invited', 'viewed') and r.status = 'open' and r.response_deadline_at > now() then 0
        when i.status = 'proposed' and r.status in ('open', 'selected') then 1
        when i.status = 'snoozed' then 2
        else 3 end as sort_group,
      r.response_deadline_at as deadline,
      jsonb_build_object(
        'invitation_id', i.id, 'status', i.status, 'wave', i.wave, 'invited_at', i.invited_at,
        'snoozed_until', i.snoozed_until, 'reasons', i.reasons, 'needs_verification', to_jsonb(i.needs_verification),
        'request_status', r.status, 'occasion', r.occasion, 'kind', r.kind, 'area_label', r.area_label,
        'headcount_min', r.headcount_min, 'headcount_max', r.headcount_max, 'time_zone', r.time_zone,
        'budget_type', r.budget_type, 'budget_cents', r.budget_cents, 'payer', r.payer,
        'response_deadline_at', r.response_deadline_at,
        'open', r.status = 'open' and r.response_deadline_at > now(),
        'first_date', (select min(o.starts_at) from public.request_date_options o where o.request_id = r.id and o.removed_at is null),
        'date_count', (select count(*) from public.request_date_options o where o.request_id = r.id and o.removed_at is null),
        'slots', private.offer_slots(r.id, i.location_id),
        'my_offers', (select count(*) from public.proposals p where p.invitation_id = i.id and p.status in ('submitted', 'selected', 'booked')),
        'needs_reconfirmation', exists (select 1 from public.proposals p where p.invitation_id = i.id and p.status = 'submitted' and p.needs_reconfirmation),
        'unread', (
          select count(*) from public.threads t join public.messages m on m.thread_id = t.id
          where t.request_id = r.id and t.location_id = i.location_id and m.sender_role = 'organizer'
            and m.created_at > coalesce(t.venue_read_at, '-infinity'))
      ) as item
    from public.invitations i
    join public.requests r on r.id = i.request_id
    where i.location_id = p_location_id and i.invited_at > now() - interval '120 days'
  ) x;
  return v_result;
end;
$$;

-- One opportunity: the anonymous brief, this venue's offers, the thread and
-- everything the composer needs. Marks the invitation as viewed.
create or replace function public.venue_opportunity(p_invitation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  i public.invitations;
  r public.requests;
  l public.locations;
  v_selection public.selections;
  v_reason text;
begin
  select * into i from public.invitations x where x.id = p_invitation_id;
  if not found or not private.can_location(i.location_id, 'view') then
    perform private.fail('not_found');
  end if;
  select * into r from public.requests q where q.id = i.request_id;
  select * into l from public.locations x where x.id = i.location_id;

  if i.status = 'invited' then
    update public.invitations x set status = 'viewed', viewed_at = now() where x.id = i.id;
    i.status := 'viewed';
  end if;

  select s.* into v_selection
  from public.selections s join public.proposals p on p.id = s.proposal_id
  where s.request_id = r.id and p.location_id = l.id and s.status in ('pending', 'confirmed')
  order by s.created_at desc limit 1;

  -- Why a new offer cannot be sent, if it cannot.
  v_reason := case
    when not private.can_location(l.id, 'propose') then 'no_permission'
    when r.status <> 'open' then 'request_' || r.status
    when not private.location_is_live(l) then 'venue_not_live'
    when i.status = 'passed' then 'passed'
    when i.status = 'closed' then 'closed'
    when r.response_deadline_at <= now() then 'deadline_passed'
    when not (private.offer_slots(r.id, l.id) ->> 'mine')::boolean
      and private.live_offer_count(r.id) >= (private.settings()).max_offers then 'offer_cap_reached'
    else null end;

  return jsonb_build_object(
    'invitation', jsonb_build_object('id', i.id, 'status', i.status, 'wave', i.wave, 'invited_at', i.invited_at,
      'reasons', i.reasons, 'needs_verification', to_jsonb(i.needs_verification), 'pass_reason', i.pass_reason,
      'snoozed_until', i.snoozed_until, 'matched_space_id', i.space_id),
    -- No organizer identity or contact details in the brief.
    'brief', private.brief_json(r),
    'can_propose', v_reason is null,
    'blocked_reason', v_reason,
    'slots', private.offer_slots(r.id, l.id),
    'location', jsonb_build_object('id', l.id, 'name', l.name, 'time_zone', l.time_zone, 'booking_url', l.booking_url,
      'phone', l.phone, 'default_cancellation_terms', l.default_cancellation_terms, 'features', l.features,
      'age_policy', l.age_policy,
      'can', jsonb_build_object('propose', private.can_location(l.id, 'propose'), 'confirm', private.can_location(l.id, 'confirm'))),
    'spaces', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'seated_capacity', s.seated_capacity,
        'standing_capacity', s.standing_capacity, 'active_capacity', s.active_capacity, 'fb_minimum_cents', s.fb_minimum_cents,
        'room_fee_cents', s.room_fee_cents, 'features', s.features, 'offers_meal', s.offers_meal, 'offers_activity', s.offers_activity)
        order by s.position, s.name)
      from public.spaces s where s.location_id = l.id and s.active
    ), '[]'::jsonb),
    'templates', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'space_id', t.space_id, 'payload', t.payload) order by t.name)
      from public.offer_templates t where t.location_id = l.id and t.archived_at is null
    ), '[]'::jsonb),
    'offers', coalesce((
      select jsonb_agg(private.offer_json(p, r, 'venue') || jsonb_build_object(
          'quote_input', (select v.quote_input from public.proposal_versions v where v.id = p.current_version_id),
          'version_count', p.current_version_no)
        order by p.created_at)
      from public.proposals p where p.invitation_id = i.id
    ), '[]'::jsonb),
    'thread', private.thread_json(r.id, l.id, 'venue'),
    -- The organizer's contact details are released only after they select
    -- this venue (they agree to that when selecting).
    'selection', case when v_selection.id is null then null else jsonb_build_object(
      'id', v_selection.id, 'status', v_selection.status, 'proposal_id', v_selection.proposal_id,
      'version_id', v_selection.version_id, 'confirm_by', v_selection.confirm_by, 'created_at', v_selection.created_at,
      'contact_name', v_selection.contact_name, 'contact_phone', v_selection.contact_phone,
      'contact_email', (select pr.email from public.profiles pr where pr.id = v_selection.organizer_id)
    ) end,
    'booking', (
      select private.booking_json(b) from public.bookings b
      where b.request_id = r.id and b.location_id = l.id order by b.created_at desc limit 1
    )
  );
end;
$$;

-- The venue's booking queue: selections awaiting confirmation and bookings.
create or replace function public.venue_bookings(p_location_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_location(p_location_id, 'view');
  select jsonb_build_object(
    'can_confirm', private.can_location(p_location_id, 'confirm'),
    'awaiting', coalesce((
      select jsonb_agg(jsonb_build_object(
        'selection_id', s.id, 'invitation_id', p.invitation_id, 'proposal_id', p.id, 'label', p.label,
        'occasion', r.occasion, 'confirm_by', s.confirm_by, 'selected_at', s.created_at,
        'contact_name', s.contact_name, 'contact_phone', s.contact_phone,
        'contact_email', (select pr.email from public.profiles pr where pr.id = s.organizer_id),
        'starts_at', v.starts_at, 'ends_at', v.ends_at, 'time_zone', v.time_zone, 'headcount', v.headcount_basis,
        'space_name', v.space_name, 'total_cents', v.total_cents, 'due_now_cents', v.due_now_cents,
        'price_type', v.price_type, 'handoff_url', v.handoff_url
      ) order by s.confirm_by)
      from public.selections s
      join public.proposals p on p.id = s.proposal_id
      join public.proposal_versions v on v.id = s.version_id
      join public.requests r on r.id = s.request_id
      where p.location_id = p_location_id and s.status = 'pending'
    ), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(private.booking_json(b) || jsonb_build_object(
        'occasion', r.occasion, 'invitation_id', p.invitation_id,
        'contact_name', s.contact_name, 'contact_phone', s.contact_phone,
        'contact_email', (select pr.email from public.profiles pr where pr.id = b.organizer_id)
      ) order by b.starts_at desc)
      from public.bookings b
      join public.requests r on r.id = b.request_id
      join public.proposals p on p.id = b.proposal_id
      join public.selections s on s.id = b.selection_id
      where b.location_id = p_location_id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.venue_usage(p_location_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.platform_settings := private.settings();
  l public.locations;
  v_period date;
begin
  perform private.require_location(p_location_id, 'view');
  select * into l from public.locations x where x.id = p_location_id;
  v_period := private.billing_period_start(p_location_id);
  return jsonb_build_object(
    'billing_mode', v_settings.billing_mode,
    'free_proposals_per_period', v_settings.free_proposals_per_period,
    'subscription_price_cents', v_settings.subscription_price_cents,
    'period_start', v_period,
    'period_end', (v_period + interval '1 month')::date,
    'used', private.usage_in_period(p_location_id),
    'subscription_status', l.subscription_status,
    'subscription_period_end', l.subscription_period_end,
    'can_manage_billing', private.can_location(p_location_id, 'billing'),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('created_at', u.created_at, 'kind', u.kind, 'quantity', u.quantity,
        'period_start', u.period_start, 'note', u.note,
        'occasion', (select r.occasion from public.requests r where r.id = u.request_id)) order by u.created_at desc)
      from (select * from public.usage_ledger x where x.location_id = p_location_id order by x.created_at desc limit 50) u
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.public_config() to anon, authenticated;
grant execute on function public.shared_shortlist(text) to anon, authenticated;
grant execute on function public.organizer_requests() to authenticated;
grant execute on function public.organizer_request(uuid) to authenticated;
grant execute on function public.venue_home() to authenticated;
grant execute on function public.venue_inbox(uuid) to authenticated;
grant execute on function public.venue_opportunity(uuid) to authenticated;
grant execute on function public.venue_bookings(uuid) to authenticated;
grant execute on function public.venue_usage(uuid) to authenticated;
