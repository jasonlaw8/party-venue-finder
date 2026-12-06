-- Selection, confirmation, cancellation, changes and share links.
--
-- State transitions (HANDOFF section 8):
--   open -> selected      organizer accepts one exact, current, unexpired version
--   selected -> booked    authorised venue staff confirm, exactly once
--   selected -> open      venue declines, payment/hold fails, selection expires
--                         or the organizer withdraws
--   booked -> cancelled   either side cancels; history and terms are preserved

create or replace function private.booking_reference()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_ref text;
  v_bytes bytea;
  n integer;
begin
  loop
    v_bytes := extensions.gen_random_bytes(8);
    v_ref := 'PVF-';
    for n in 0..7 loop
      v_ref := v_ref || substr(v_alphabet, 1 + (get_byte(v_bytes, n) % length(v_alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.bookings b where b.reference = v_ref);
  end loop;
  return v_ref;
end;
$$;

-- ---------------------------------------------------------------------------
-- select_proposal
-- ---------------------------------------------------------------------------

create or replace function public.select_proposal(
  p_proposal_id uuid,
  p_version_id uuid,
  p_accept_terms boolean,
  p_contact_name text,
  p_contact_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_settings public.platform_settings := private.settings();
  r public.requests;
  p public.proposals;
  v public.proposal_versions;
  v_selection_id uuid;
  v_confirm_by timestamptz;
begin
  select x.request_id into r.id from public.proposals x where x.id = p_proposal_id;
  -- Lock order is always request first, then proposal.
  select * into r from public.requests q where q.id = r.id for update;
  if not found or r.organizer_id <> v_uid then
    perform private.fail('not_found');
  end if;
  select * into p from public.proposals x where x.id = p_proposal_id for update;

  if p_accept_terms is not true then
    perform private.fail('terms_not_accepted');
  end if;
  if length(btrim(coalesce(p_contact_name, ''))) < 2 then
    perform private.fail('invalid_request', 'contact_name');
  end if;
  if r.status = 'selected' then
    perform private.fail('already_selected');
  end if;
  if r.status <> 'open' then
    perform private.fail('request_not_open');
  end if;
  if p.status <> 'submitted' then
    perform private.fail('proposal_not_available');
  end if;
  -- The organizer must be accepting the exact version on screen.
  if p.current_version_id is distinct from p_version_id then
    perform private.fail('version_superseded');
  end if;
  if p.needs_reconfirmation then
    perform private.fail('needs_reconfirmation');
  end if;

  select * into v from public.proposal_versions x where x.id = p.current_version_id;
  if v.expires_at <= now() or v.starts_at <= now() then
    perform private.fail('proposal_expired');
  end if;

  v_confirm_by := least(now() + make_interval(hours => v_settings.selection_confirm_hours), v.starts_at);

  -- The unique index on live selections makes a second winner impossible
  -- even if two requests race past the checks above.
  begin
    insert into public.selections (request_id, proposal_id, version_id, organizer_id, contact_name, contact_phone, confirm_by)
    values (r.id, p.id, v.id, v_uid, btrim(p_contact_name), nullif(btrim(coalesce(p_contact_phone, '')), ''), v_confirm_by)
    returning id into v_selection_id;
  exception when unique_violation then
    perform private.fail('already_selected');
  end;

  update public.requests q set status = 'selected' where q.id = r.id;
  update public.proposals x set status = 'selected' where x.id = p.id;

  update public.profiles pr
  set full_name = coalesce(pr.full_name, btrim(p_contact_name)),
      phone = coalesce(pr.phone, nullif(btrim(coalesce(p_contact_phone, '')), ''))
  where pr.id = v_uid;

  perform private.enqueue_location_email(p.location_id, 'confirm', 'selection_made',
    jsonb_build_object('request_id', r.id, 'proposal_id', p.id, 'selection_id', v_selection_id,
      'location_id', p.location_id, 'occasion', r.occasion, 'confirm_by', v_confirm_by, 'time_zone', v.time_zone,
      'due_now_cents', v.due_now_cents),
    'selection_made:' || v_selection_id);
  perform private.audit('organizer', 'selection.create', 'selection', v_selection_id, r.id, p.location_id,
    jsonb_build_object('proposal_id', p.id, 'version_id', v.id, 'confirm_by', v_confirm_by));

  return jsonb_build_object('selection_id', v_selection_id, 'confirm_by', v_confirm_by);
end;
$$;

-- Put a request back on the market after a selection falls through.
-- Releases only this selection's lock.
create or replace function private.release_selection(
  p_selection_id uuid,
  p_status text,
  p_reason text,
  p_proposal_status text,
  p_actor_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.selections;
  r public.requests;
begin
  select * into s from public.selections x where x.id = p_selection_id;
  select * into r from public.requests q where q.id = s.request_id for update;
  select * into s from public.selections x where x.id = p_selection_id for update;
  if s.status <> 'pending' then
    return;
  end if;

  update public.selections x
  set status = p_status, resolved_at = now(), resolution_reason = p_reason
  where x.id = s.id;

  update public.proposals x
  set status = p_proposal_status,
      status_reason = p_reason,
      -- An offer returning to the market must be rechecked by the venue.
      needs_reconfirmation = (p_proposal_status = 'submitted' and p_status = 'expired')
  where x.id = s.proposal_id and x.status = 'selected';

  update public.requests q set status = 'open' where q.id = r.id and q.status = 'selected';

  -- Other offers may have lapsed while this one was pending.
  update public.proposals x set status = 'expired', status_reason = 'offer_expired'
  where x.request_id = r.id and x.status = 'submitted'
    and exists (select 1 from public.proposal_versions v where v.id = x.current_version_id and v.expires_at <= now());

  perform private.audit(p_actor_role, 'selection.' || p_status, 'selection', s.id, r.id,
    (select x.location_id from public.proposals x where x.id = s.proposal_id),
    jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.withdraw_selection(p_selection_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  s public.selections;
  v_location uuid;
  r public.requests;
begin
  select * into s from public.selections x where x.id = p_selection_id;
  if not found or s.organizer_id <> v_uid then
    perform private.fail('not_found');
  end if;
  if s.status <> 'pending' then
    perform private.fail('selection_not_pending');
  end if;
  perform private.release_selection(s.id, 'withdrawn', 'organizer_withdrew', 'submitted', 'organizer');

  select x.location_id into v_location from public.proposals x where x.id = s.proposal_id;
  select * into r from public.requests q where q.id = s.request_id;
  perform private.enqueue_location_email(v_location, 'confirm', 'selection_released',
    jsonb_build_object('request_id', r.id, 'proposal_id', s.proposal_id, 'location_id', v_location,
      'occasion', r.occasion, 'reason', 'organizer_withdrew'),
    'selection_released:' || s.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- confirm_selection: only staff with the confirm permission. Finalises once.
-- ---------------------------------------------------------------------------

create or replace function public.confirm_selection(
  p_selection_id uuid,
  p_venue_reference text,
  p_deposit_status text,
  p_payment_verification text default null,
  p_payment_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  s public.selections;
  r public.requests;
  p public.proposals;
  v public.proposal_versions;
  l public.locations;
  b public.bookings;
  v_other record;
  v_reference text;
  v_booking_id uuid;
begin
  select * into s from public.selections x where x.id = p_selection_id;
  if not found then
    perform private.fail('not_found');
  end if;
  select * into p from public.proposals x where x.id = s.proposal_id;
  if not private.can_location(p.location_id, 'view') then
    perform private.fail('not_found');
  end if;
  if not private.can_location(p.location_id, 'confirm') then
    perform private.fail('confirm_permission_required');
  end if;

  select * into r from public.requests q where q.id = s.request_id for update;
  select * into s from public.selections x where x.id = p_selection_id for update;

  -- Replaying a confirmation returns the booking that already exists.
  if s.status = 'confirmed' then
    select * into b from public.bookings x where x.selection_id = s.id;
    return jsonb_build_object('booking_id', b.id, 'reference', b.reference, 'duplicate', true);
  end if;

  if s.status <> 'pending' or s.confirm_by <= now() then
    -- A late confirmation never displaces whatever happened since. It is
    -- recorded for a person to reconcile.
    insert into public.reconciliation_items (kind, request_id, location_id, detail)
    values ('late_confirmation', r.id, p.location_id,
      jsonb_build_object('selection_id', s.id, 'selection_status', s.status, 'confirm_by', s.confirm_by,
        'attempted_by', v_uid, 'venue_reference', left(p_venue_reference, 120)));
    perform private.alert_ops('Late booking confirmation needs review',
      jsonb_build_object('request_id', r.id, 'selection_id', s.id), 'late_confirmation:' || s.id || ':' || to_char(now(), 'YYYYMMDDHH24'));
    if s.status = 'pending' then
      perform private.release_selection(s.id, 'expired', 'confirmation_deadline_passed', 'submitted', 'system');
    end if;
    return jsonb_build_object('error', 'selection_expired');
  end if;

  if p_deposit_status not in ('not_required', 'waived', 'collected_by_venue') then
    perform private.fail('invalid_request', 'deposit_status');
  end if;
  select * into v from public.proposal_versions x where x.id = s.version_id;
  -- A collected payment must say how the venue verified it.
  if p_deposit_status = 'collected_by_venue'
     and coalesce(p_payment_verification, 'not_applicable') = 'not_applicable' then
    perform private.fail('payment_verification_required');
  end if;
  -- An offer with money due now cannot be confirmed as "not required".
  if v.due_now_cents > 0 and p_deposit_status = 'not_required' then
    perform private.fail('deposit_decision_required');
  end if;

  select * into l from public.locations x where x.id = p.location_id;
  v_reference := private.booking_reference();

  insert into public.bookings (
    reference, request_id, selection_id, proposal_id, version_id, location_id, organizer_id,
    headcount, starts_at, ends_at, total_cents, terms_snapshot, final_headcount_due_at,
    venue_reference, confirmed_by, deposit_status, payment_verification, payment_note
  ) values (
    v_reference, r.id, s.id, p.id, v.id, p.location_id, r.organizer_id,
    v.headcount_basis, v.starts_at, v.ends_at, v.total_cents,
    to_jsonb(v) || jsonb_build_object('venue_name', l.name, 'venue_address',
      concat_ws(', ', l.address_line, l.city, l.region, l.postal_code), 'request_revision_no', r.revision_no),
    v.starts_at - make_interval(days => v.final_headcount_days),
    nullif(btrim(coalesce(p_venue_reference, '')), ''), v_uid, p_deposit_status,
    case when p_deposit_status = 'collected_by_venue' then p_payment_verification else 'not_applicable' end,
    nullif(btrim(coalesce(p_payment_note, '')), '')
  )
  returning id into v_booking_id;

  update public.selections x set status = 'confirmed', resolved_at = now() where x.id = s.id;
  update public.proposals x set status = 'booked' where x.id = p.id;
  update public.requests q set status = 'booked', closed_at = now(), closed_reason = 'booked' where q.id = r.id;

  -- Only now are the other venues told, and their offers closed.
  for v_other in
    update public.proposals x set status = 'closed', status_reason = 'another_venue_booked'
    where x.request_id = r.id and x.id <> p.id and x.status = 'submitted'
    returning x.id, x.location_id
  loop
    if v_other.location_id <> p.location_id then
      perform private.enqueue_location_email(v_other.location_id, 'propose', 'proposal_closed',
        jsonb_build_object('request_id', r.id, 'proposal_id', v_other.id, 'location_id', v_other.location_id,
          'occasion', r.occasion, 'reason', 'another_venue_booked'),
        'proposal_closed:' || v_other.id || ':booked');
    end if;
  end loop;
  update public.invitations i set status = 'closed'
  where i.request_id = r.id and i.status in ('invited', 'viewed', 'snoozed');

  perform private.enqueue_email('booking_confirmed', r.organizer_id,
    jsonb_build_object('request_id', r.id, 'booking_id', v_booking_id, 'reference', v_reference,
      'occasion', r.occasion, 'venue_name', l.name, 'starts_at', v.starts_at, 'time_zone', v.time_zone),
    'booking_confirmed:' || v_booking_id);
  perform private.audit('venue', 'booking.confirm', 'booking', v_booking_id, r.id, p.location_id,
    jsonb_build_object('reference', v_reference, 'deposit_status', p_deposit_status,
      'payment_verification', p_payment_verification, 'venue_reference', left(p_venue_reference, 120)));

  return jsonb_build_object('booking_id', v_booking_id, 'reference', v_reference, 'duplicate', false);
end;
$$;

-- The venue cannot honour the selection: space gone, payment or hold failed,
-- agreement not completed. The request reopens.
create or replace function public.decline_selection(p_selection_id uuid, p_reason_code text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.selections;
  p public.proposals;
  r public.requests;
begin
  perform private.require_user();
  select * into s from public.selections x where x.id = p_selection_id;
  if not found then
    perform private.fail('not_found');
  end if;
  select * into p from public.proposals x where x.id = s.proposal_id;
  if not private.can_location(p.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  if p_reason_code not in ('unavailable', 'payment_failed', 'hold_expired', 'agreement_not_completed', 'other') then
    perform private.fail('invalid_request', 'reason');
  end if;
  if s.status = 'declined' then
    return;
  end if;
  if s.status <> 'pending' then
    perform private.fail('selection_not_pending');
  end if;

  perform private.release_selection(s.id, 'declined',
    p_reason_code || coalesce(': ' || left(nullif(btrim(p_note), ''), 300), ''), 'declined', 'venue');

  select * into r from public.requests q where q.id = s.request_id;
  perform private.enqueue_email('selection_released', r.organizer_id,
    jsonb_build_object('request_id', r.id, 'proposal_id', p.id, 'occasion', r.occasion, 'reason', p_reason_code,
      'venue_name', (select l.name from public.locations l where l.id = p.location_id), 'to', 'organizer'),
    'selection_released:' || s.id);
  if r.response_deadline_at > now() then
    perform private.request_top_up(r.id, 'decline:' || s.id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- After booking: cancel, refund status, outcome, changes
-- ---------------------------------------------------------------------------

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  b public.bookings;
  r public.requests;
  v_role text;
begin
  select * into b from public.bookings x where x.id = p_booking_id;
  if not found then
    perform private.fail('not_found');
  end if;
  if b.organizer_id = v_uid then
    v_role := 'organizer';
  elsif private.can_location(b.location_id, 'confirm') then
    v_role := 'venue';
  elsif private.can_location(b.location_id, 'view') then
    perform private.fail('confirm_permission_required');
  elsif private.is_admin() then
    v_role := 'admin';
  else
    perform private.fail('not_found');
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.fail('invalid_request', 'reason');
  end if;

  select * into r from public.requests q where q.id = b.request_id for update;
  select * into b from public.bookings x where x.id = p_booking_id for update;
  if b.status = 'cancelled' then
    return;
  end if;
  if b.status <> 'confirmed' then
    perform private.fail('booking_not_active');
  end if;

  update public.bookings x
  set status = 'cancelled', cancelled_at = now(), cancelled_by_role = v_role, cancel_reason = left(btrim(p_reason), 500),
      -- If money changed hands the venue owes a decision; nothing is marked
      -- refunded until the venue says so.
      refund_status = case when x.deposit_status = 'collected_by_venue' then 'venue_managed_pending' else 'not_applicable' end
  where x.id = b.id;
  update public.booking_changes c set status = 'withdrawn', responded_at = now()
  where c.booking_id = b.id and c.status = 'proposed';
  -- Release the selection so the organizer can choose again after reopening.
  update public.selections s set status = 'cancelled', resolution_reason = 'booking_cancelled'
  where s.id = b.selection_id;
  update public.proposals p set status = 'closed', status_reason = 'booking_cancelled'
  where p.id = b.proposal_id and p.status = 'booked';
  update public.requests q set status = 'cancelled', closed_reason = 'booking_cancelled' where q.id = r.id;

  if v_role <> 'organizer' then
    perform private.enqueue_email('booking_cancelled', b.organizer_id,
      jsonb_build_object('request_id', r.id, 'booking_id', b.id, 'reference', b.reference, 'occasion', r.occasion,
        'by', v_role, 'to', 'organizer'),
      'booking_cancelled:' || b.id || ':organizer');
  end if;
  if v_role <> 'venue' then
    perform private.enqueue_location_email(b.location_id, 'confirm', 'booking_cancelled',
      jsonb_build_object('request_id', r.id, 'booking_id', b.id, 'reference', b.reference, 'occasion', r.occasion,
        'location_id', b.location_id, 'by', v_role, 'to', 'venue'),
      'booking_cancelled:' || b.id || ':venue');
  end if;
  perform private.audit(v_role, 'booking.cancel', 'booking', b.id, r.id, b.location_id,
    jsonb_build_object('reason', left(p_reason, 500)));
end;
$$;

-- The venue records what happened with the money. "Pending" is not "refunded".
create or replace function public.record_refund(p_booking_id uuid, p_refund_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  perform private.require_user();
  select * into b from public.bookings x where x.id = p_booking_id for update;
  if not found or not private.can_location(b.location_id, 'view') then
    perform private.fail('not_found');
  end if;
  if not private.can_location(b.location_id, 'confirm') then
    perform private.fail('confirm_permission_required');
  end if;
  if b.status <> 'cancelled' then
    perform private.fail('booking_not_cancelled');
  end if;
  if p_refund_status not in ('venue_managed_pending', 'refund_confirmed', 'no_refund_due') then
    perform private.fail('invalid_request', 'refund_status');
  end if;
  update public.bookings x
  set refund_status = p_refund_status, refund_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500)
  where x.id = b.id;
  perform private.enqueue_email('refund_updated', b.organizer_id,
    jsonb_build_object('request_id', b.request_id, 'booking_id', b.id, 'reference', b.reference, 'refund_status', p_refund_status),
    'refund_updated:' || b.id || ':' || p_refund_status);
  perform private.audit('venue', 'booking.refund', 'booking', b.id, b.request_id, b.location_id,
    jsonb_build_object('refund_status', p_refund_status));
end;
$$;

-- Did the event take place? Either side may record it once it has started.
create or replace function public.record_outcome(p_booking_id uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  b public.bookings;
  v_role text;
begin
  select * into b from public.bookings x where x.id = p_booking_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if b.organizer_id = v_uid then
    v_role := 'organizer';
  elsif private.can_location(b.location_id, 'propose') then
    v_role := 'venue';
  else
    perform private.fail('not_found');
  end if;
  if p_outcome not in ('completed', 'no_show') then
    perform private.fail('invalid_request', 'outcome');
  end if;
  if b.status not in ('confirmed', 'completed', 'no_show') then
    perform private.fail('booking_not_active');
  end if;
  if b.starts_at > now() then
    perform private.fail('event_not_started');
  end if;
  update public.bookings x set status = p_outcome, outcome_recorded_at = now() where x.id = b.id;
  update public.requests q set status = 'completed' where q.id = b.request_id and q.status = 'booked' and p_outcome = 'completed';
  perform private.audit(v_role, 'booking.outcome', 'booking', b.id, b.request_id, b.location_id,
    jsonb_build_object('outcome', p_outcome));
end;
$$;

create or replace function public.propose_booking_change(
  p_booking_id uuid,
  p_new_headcount integer,
  p_new_local_date date,
  p_new_start_time time,
  p_new_end_time time,
  p_new_total_cents bigint,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  b public.bookings;
  v_role text;
  v_id uuid;
  v_occasion text;
begin
  select * into b from public.bookings x where x.id = p_booking_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if b.organizer_id = v_uid then
    v_role := 'organizer';
  elsif private.can_location(b.location_id, 'propose') then
    v_role := 'venue';
  else
    perform private.fail('not_found');
  end if;
  if b.status <> 'confirmed' then
    perform private.fail('booking_not_active');
  end if;
  if p_new_headcount is null and p_new_local_date is null and p_new_start_time is null
     and p_new_end_time is null and p_new_total_cents is null then
    perform private.fail('invalid_request', 'nothing_to_change');
  end if;
  -- Only the venue states prices.
  if v_role = 'organizer' and p_new_total_cents is not null then
    perform private.fail('invalid_request', 'total');
  end if;
  if exists (select 1 from public.booking_changes c where c.booking_id = b.id and c.status = 'proposed') then
    perform private.fail('change_already_pending');
  end if;

  insert into public.booking_changes (booking_id, seq, proposed_by_role, proposed_by, new_headcount, new_local_date,
    new_start_time, new_end_time, new_total_cents, note)
  values (b.id, (select coalesce(max(c.seq), 0) + 1 from public.booking_changes c where c.booking_id = b.id),
    v_role, v_uid, p_new_headcount, p_new_local_date, p_new_start_time, p_new_end_time, p_new_total_cents, btrim(p_note))
  returning id into v_id;

  select q.occasion into v_occasion from public.requests q where q.id = b.request_id;
  if v_role = 'organizer' then
    perform private.enqueue_location_email(b.location_id, 'manage', 'booking_change_proposed',
      jsonb_build_object('request_id', b.request_id, 'booking_id', b.id, 'reference', b.reference,
        'location_id', b.location_id, 'occasion', v_occasion, 'to', 'venue'),
      'booking_change:' || v_id);
  else
    perform private.enqueue_email('booking_change_proposed', b.organizer_id,
      jsonb_build_object('request_id', b.request_id, 'booking_id', b.id, 'reference', b.reference,
        'occasion', v_occasion, 'to', 'organizer'),
      'booking_change:' || v_id);
  end if;
  perform private.audit(v_role, 'booking.change_proposed', 'booking', b.id, b.request_id, b.location_id,
    jsonb_build_object('change_id', v_id));
  return v_id;
end;
$$;

-- The other side accepts or rejects. Accepting is the fresh consent the
-- change needs; the original terms snapshot is never altered.
create or replace function public.respond_booking_change(p_change_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  c public.booking_changes;
  b public.bookings;
  v_role text;
  v_tz text;
  v_date date;
  v_start time;
  v_end time;
  v_starts timestamptz;
  v_ends timestamptz;
begin
  select * into c from public.booking_changes x where x.id = p_change_id;
  if not found then
    perform private.fail('not_found');
  end if;
  select * into b from public.bookings x where x.id = c.booking_id for update;
  select * into c from public.booking_changes x where x.id = p_change_id for update;

  if b.organizer_id = v_uid then
    v_role := 'organizer';
  elsif private.can_location(b.location_id, 'confirm') then
    v_role := 'venue';
  elsif private.can_location(b.location_id, 'view') then
    perform private.fail('confirm_permission_required');
  else
    perform private.fail('not_found');
  end if;
  if c.status <> 'proposed' then
    perform private.fail('change_not_pending');
  end if;

  -- The proposer may only withdraw; consent must come from the other side.
  if v_role = c.proposed_by_role then
    if p_accept then
      perform private.fail('own_change');
    end if;
    update public.booking_changes x set status = 'withdrawn', responded_by = v_uid, responded_at = now() where x.id = c.id;
    return;
  end if;

  if not p_accept then
    update public.booking_changes x set status = 'rejected', responded_by = v_uid, responded_at = now() where x.id = c.id;
  else
    if b.status <> 'confirmed' then
      perform private.fail('booking_not_active');
    end if;
    v_tz := b.terms_snapshot ->> 'time_zone';
    v_date := coalesce(c.new_local_date, (b.starts_at at time zone v_tz)::date);
    v_start := coalesce(c.new_start_time, (b.starts_at at time zone v_tz)::time);
    v_end := coalesce(c.new_end_time, (b.ends_at at time zone v_tz)::time);
    v_starts := (v_date + v_start) at time zone v_tz;
    v_ends := (v_date + v_end) at time zone v_tz;
    if v_ends <= v_starts then
      v_ends := ((v_date + 1) + v_end) at time zone v_tz;
    end if;

    update public.booking_changes x set status = 'accepted', responded_by = v_uid, responded_at = now() where x.id = c.id;
    update public.bookings x
    set headcount = coalesce(c.new_headcount, x.headcount),
        starts_at = v_starts,
        ends_at = v_ends,
        total_cents = coalesce(c.new_total_cents, x.total_cents),
        change_seq = c.seq
    where x.id = b.id;
  end if;

  if c.proposed_by_role = 'organizer' then
    perform private.enqueue_email('booking_change_resolved', b.organizer_id,
      jsonb_build_object('request_id', b.request_id, 'booking_id', b.id, 'reference', b.reference, 'accepted', p_accept, 'to', 'organizer'),
      'booking_change_resolved:' || c.id);
  else
    perform private.enqueue_location_email(b.location_id, 'manage', 'booking_change_resolved',
      jsonb_build_object('request_id', b.request_id, 'booking_id', b.id, 'reference', b.reference,
        'location_id', b.location_id, 'accepted', p_accept, 'to', 'venue'),
      'booking_change_resolved:' || c.id);
  end if;
  perform private.audit(v_role, 'booking.change_' || case when p_accept then 'accepted' else 'rejected' end,
    'booking', b.id, b.request_id, b.location_id, jsonb_build_object('change_id', c.id, 'seq', c.seq));
end;
$$;

-- ---------------------------------------------------------------------------
-- Share links
-- ---------------------------------------------------------------------------

create or replace function public.create_share(p_request_id uuid, p_label text, p_days integer default 14)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_token text := private.random_token(32);
  v_id uuid;
begin
  if not private.owns_request(p_request_id) then
    perform private.fail('not_found');
  end if;
  if p_days is null or p_days not between 1 and 60 then
    perform private.fail('invalid_request', 'days');
  end if;
  if (select count(*) from public.shares s where s.request_id = p_request_id and s.revoked_at is null and s.expires_at > now()) >= 10 then
    perform private.fail('too_many_shares');
  end if;
  insert into public.shares (request_id, token_hash, label, created_by, expires_at)
  values (p_request_id, private.sha256_hex(v_token), left(nullif(btrim(coalesce(p_label, '')), ''), 80), v_uid,
    now() + make_interval(days => p_days))
  returning id into v_id;
  perform private.audit('organizer', 'share.create', 'share', v_id, p_request_id, null, '{}'::jsonb);
  -- The token is shown once; only its hash is stored.
  return jsonb_build_object('share_id', v_id, 'token', v_token);
end;
$$;

create or replace function public.revoke_share(p_share_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shares;
begin
  perform private.require_user();
  select * into s from public.shares x where x.id = p_share_id;
  if not found or not (private.owns_request(s.request_id) or private.is_admin()) then
    perform private.fail('not_found');
  end if;
  update public.shares x set revoked_at = coalesce(x.revoked_at, now()) where x.id = s.id;
  perform private.audit(case when private.is_admin() and not private.owns_request(s.request_id) then 'admin' else 'organizer' end,
    'share.revoke', 'share', s.id, s.request_id, null, '{}'::jsonb);
end;
$$;

grant execute on function public.select_proposal(uuid, uuid, boolean, text, text) to authenticated;
grant execute on function public.withdraw_selection(uuid) to authenticated;
grant execute on function public.confirm_selection(uuid, text, text, text, text) to authenticated;
grant execute on function public.decline_selection(uuid, text, text) to authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.record_refund(uuid, text, text) to authenticated;
grant execute on function public.record_outcome(uuid, text) to authenticated;
grant execute on function public.propose_booking_change(uuid, integer, date, time, time, bigint, text) to authenticated;
grant execute on function public.respond_booking_change(uuid, boolean) to authenticated;
grant execute on function public.create_share(uuid, text, integer) to authenticated;
grant execute on function public.revoke_share(uuid) to authenticated;
