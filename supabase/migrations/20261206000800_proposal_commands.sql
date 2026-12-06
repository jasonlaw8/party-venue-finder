-- Venue commands on opportunities and proposals, plus messaging.

-- ---------------------------------------------------------------------------
-- pass / snooze
-- ---------------------------------------------------------------------------

create or replace function public.pass_invitation(p_invitation_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.invitations;
begin
  perform private.require_user();
  select * into i from public.invitations x where x.id = p_invitation_id for update;
  if not found or not private.can_location(i.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  if i.status = 'passed' then
    return;
  end if;
  if i.status not in ('invited', 'viewed', 'snoozed') then
    perform private.fail('invitation_not_open');
  end if;

  update public.invitations x
  set status = 'passed', pass_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 300), responded_at = now()
  where x.id = i.id;

  perform private.audit('venue', 'invitation.pass', 'invitation', i.id, i.request_id, i.location_id,
    jsonb_build_object('reason', left(p_reason, 300)));
  -- A pass never uses quota, and frees room for another venue.
  perform private.request_top_up(i.request_id, 'pass:' || i.id);
end;
$$;

create or replace function public.snooze_invitation(p_invitation_id uuid, p_hours integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.invitations;
begin
  perform private.require_user();
  if p_hours is null or p_hours not between 1 and 72 then
    perform private.fail('invalid_request', 'hours');
  end if;
  select * into i from public.invitations x where x.id = p_invitation_id for update;
  if not found or not private.can_location(i.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  if i.status not in ('invited', 'viewed', 'snoozed') then
    perform private.fail('invitation_not_open');
  end if;
  update public.invitations x
  set status = 'snoozed', snoozed_until = now() + make_interval(hours => p_hours)
  where x.id = i.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- submit_proposal: a first offer, an alternate package, or a revision
-- ---------------------------------------------------------------------------

create or replace function public.submit_proposal(
  p_invitation_id uuid,
  p_proposal_id uuid,
  p_payload jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_settings public.platform_settings := private.settings();
  i public.invitations;
  r public.requests;
  l public.locations;
  s public.spaces;
  p public.proposals;
  v public.proposal_versions;
  o public.request_date_options;
  v_existing record;
  v_is_new boolean := p_proposal_id is null;
  v_first_for_venue boolean;
  v_key text;
  v_version_id uuid := gen_random_uuid();
  v_proposal_id uuid;
  v_quote jsonb := p_payload -> 'quote';
  v_lines_total bigint;
  v_link jsonb;
  v_period date;
begin
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 80 then
    perform private.fail('invalid_request', 'idempotency_key');
  end if;

  -- A retried submit returns the version it already created.
  select pv.id, pv.proposal_id, pv.version_no into v_existing
  from public.proposal_versions pv
  where pv.created_by = v_uid and pv.idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('proposal_id', v_existing.proposal_id, 'version_id', v_existing.id,
      'version_no', v_existing.version_no, 'duplicate', true);
  end if;

  select * into i from public.invitations x where x.id = p_invitation_id;
  if not found or not private.can_location(i.location_id, 'propose') then
    perform private.fail('not_found');
  end if;

  -- Lock the request: the distinct-offer cap is enforced under this lock.
  select * into r from public.requests q where q.id = i.request_id for update;
  select * into l from public.locations x where x.id = i.location_id;

  if r.status <> 'open' then
    perform private.fail('request_not_open');
  end if;
  if not private.location_is_live(l) then
    perform private.fail('venue_not_live');
  end if;
  if i.status not in ('invited', 'viewed', 'snoozed', 'proposed') then
    perform private.fail('invitation_not_open');
  end if;

  if v_is_new then
    if r.response_deadline_at <= now() then
      perform private.fail('deadline_passed');
    end if;
    if (select count(*) from public.proposals x
        where x.request_id = r.id and x.location_id = l.id and x.status = 'submitted') >= 3 then
      perform private.fail('too_many_packages');
    end if;
  else
    select * into p from public.proposals x where x.id = p_proposal_id for update;
    if not found or p.invitation_id <> i.id then
      perform private.fail('not_found');
    end if;
    if p.status <> 'submitted' then
      perform private.fail('proposal_not_editable');
    end if;
  end if;

  -- Does this venue already hold one of the offer slots?
  v_first_for_venue := not exists (
    select 1 from public.proposals x
    where x.request_id = r.id and x.location_id = l.id and x.status in ('submitted', 'selected', 'booked')
  );
  if v_first_for_venue and private.live_offer_count(r.id) >= v_settings.max_offers then
    perform private.fail('offer_cap_reached');
  end if;

  -- Paid mode only: over the free quota a location needs a subscription.
  -- Checked only for the first offer on a request; revisions are always free.
  v_period := private.billing_period_start(l.id);
  if v_settings.billing_mode = 'paid'
     and l.subscription_status not in ('active', 'past_due')
     and not exists (select 1 from public.usage_ledger u where u.idempotency_key = 'proposal:' || r.id || ':' || l.id)
     and private.usage_in_period(l.id) >= v_settings.free_proposals_per_period then
    perform private.fail('quota_exceeded');
  end if;

  -- Build the version row from the payload.
  v := jsonb_populate_record(null::public.proposal_versions, p_payload - 'quote' - 'quote_input' - 'links' - 'verified_requirements');

  select * into s from public.spaces x where x.id = v.space_id and x.location_id = l.id and x.active;
  if not found then
    perform private.fail('invalid_proposal', 'space');
  end if;

  -- Date: one of the organizer's options, or an alternative when they are flexible.
  if v.date_option_id is not null then
    select * into o from public.request_date_options x
    where x.id = v.date_option_id and x.request_id = r.id and x.removed_at is null;
    if not found then
      perform private.fail('invalid_proposal', 'date_option');
    end if;
    v.local_date := o.local_date;
    v.start_time := o.start_time;
    v.is_alternative_date := false;
  else
    if not r.dates_flexible then
      perform private.fail('alternative_date_not_allowed');
    end if;
    if v.local_date is null or v.start_time is null then
      perform private.fail('invalid_proposal', 'date');
    end if;
    v.is_alternative_date := true;
  end if;
  if v.end_time is null then
    perform private.fail('invalid_proposal', 'end_time');
  end if;

  v.time_zone := l.time_zone;
  v.starts_at := (v.local_date + v.start_time) at time zone l.time_zone;
  v.ends_at := (v.local_date + v.end_time) at time zone l.time_zone;
  if v.ends_at <= v.starts_at then
    -- The event runs past midnight.
    v.ends_at := ((v.local_date + 1) + v.end_time) at time zone l.time_zone;
  end if;
  if v.starts_at <= now() then
    perform private.fail('invalid_proposal', 'date_in_past');
  end if;

  v.headcount_min := coalesce(v.headcount_min, r.headcount_min);
  v.headcount_max := coalesce(v.headcount_max, r.headcount_max);
  v.headcount_basis := coalesce(v.headcount_basis, v.headcount_max);

  -- The form sends "valid for N hours" / "held for N hours"; the exact times
  -- are worked out here so they can never run past the event itself.
  if v.expires_at is null and (p_payload ->> 'valid_hours') ~ '^[0-9]{1,4}$' then
    v.expires_at := least(now() + make_interval(hours => (p_payload ->> 'valid_hours')::integer), v.starts_at - interval '1 hour');
  end if;
  if v.availability_status = 'hold' and v.hold_until is null and (p_payload ->> 'hold_hours') ~ '^[0-9]{1,4}$' then
    v.hold_until := least(now() + make_interval(hours => (p_payload ->> 'hold_hours')::integer), v.expires_at);
  end if;

  if v.expires_at is null or v.expires_at <= now() + interval '10 minutes' or v.expires_at > v.starts_at then
    perform private.fail('invalid_proposal', 'expires_at');
  end if;
  if v.availability_status = 'hold' and (v.hold_until is null or v.hold_until <= now()) then
    perform private.fail('invalid_proposal', 'hold_until');
  end if;
  if v.availability_status <> 'hold' then
    v.hold_until := null;
  end if;

  -- Every must-have the matcher could not establish has to be answered "yes".
  foreach v_key in array i.needs_verification loop
    if coalesce((p_payload -> 'verified_requirements' ->> v_key)::boolean, false) is not true then
      perform private.fail('requirement_unverified', v_key);
    end if;
  end loop;

  -- The calculated quote must be internally consistent.
  if jsonb_typeof(v_quote) is distinct from 'object' or jsonb_typeof(v_quote -> 'lines') is distinct from 'array' then
    perform private.fail('invalid_proposal', 'quote');
  end if;
  select coalesce(sum((x.value ->> 'amount_cents')::bigint), 0) into v_lines_total
  from jsonb_array_elements(v_quote -> 'lines') x
  where x.value ->> 'payer' = 'organizer';
  if v_lines_total <> v.total_cents or (v_quote ->> 'total_cents')::bigint <> v.total_cents
     or (v_quote ->> 'due_now_cents')::bigint <> v.due_now_cents
     or (v_quote ->> 'price_type') <> v.price_type then
    perform private.fail('invalid_proposal', 'quote_mismatch');
  end if;

  -- Links: https only.
  if jsonb_typeof(coalesce(p_payload -> 'links', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_payload -> 'links', '[]'::jsonb)) > 5 then
    perform private.fail('invalid_proposal', 'links');
  end if;
  for v_link in select * from jsonb_array_elements(coalesce(p_payload -> 'links', '[]'::jsonb)) loop
    if not private.is_safe_url(v_link ->> 'url') or (v_link ->> 'url') is null
       or length(coalesce(v_link ->> 'label', '')) not between 1 and 80 then
      perform private.fail('invalid_proposal', 'links');
    end if;
  end loop;

  if v_is_new then
    insert into public.proposals (request_id, location_id, invitation_id, label, created_by)
    values (r.id, l.id, i.id, coalesce(nullif(btrim(p_payload ->> 'label'), ''), s.name), v_uid)
    returning * into p;
  end if;
  v_proposal_id := p.id;

  insert into public.proposal_versions (
    id, proposal_id, version_no, request_revision_no, space_id, space_name, space_kind,
    date_option_id, is_alternative_date, local_date, start_time, end_time, time_zone, starts_at, ends_at,
    headcount_min, headcount_max, headcount_basis, price_type, quote_input, quote, total_cents, due_now_cents, payer,
    seating, service_style, inclusions, bar_rules, check_rules, guarantee, cancellation_terms, venue_note, links,
    verified_requirements, availability_status, availability_as_of, hold_until, expires_at, final_headcount_days,
    handoff_url, handoff_instructions, event_contact_name, event_contact_phone, idempotency_key, created_by
  ) values (
    v_version_id, v_proposal_id, p.current_version_no + 1, r.revision_no, s.id, s.name, s.kind,
    v.date_option_id, v.is_alternative_date, v.local_date, v.start_time, v.end_time, v.time_zone, v.starts_at, v.ends_at,
    v.headcount_min, v.headcount_max, v.headcount_basis, v.price_type,
    coalesce(p_payload -> 'quote_input', '{}'::jsonb), v_quote, v.total_cents, v.due_now_cents, v.payer,
    v.seating, v.service_style, v.inclusions, v.bar_rules, v.check_rules, v.guarantee, v.cancellation_terms, v.venue_note,
    coalesce(p_payload -> 'links', '[]'::jsonb), coalesce(p_payload -> 'verified_requirements', '{}'::jsonb),
    v.availability_status, now(), v.hold_until, v.expires_at, coalesce(v.final_headcount_days, 3),
    coalesce(v.handoff_url, l.booking_url), v.handoff_instructions,
    v.event_contact_name, coalesce(v.event_contact_phone, l.phone), p_idempotency_key, v_uid
  );

  insert into public.proposal_price_lines (version_id, position, kind, label, payer, quantity, unit_cents, amount_cents, is_variable)
  select v_version_id, x.ordinality::integer, x.value ->> 'kind', x.value ->> 'label', x.value ->> 'payer',
         (x.value ->> 'quantity')::numeric, (x.value ->> 'unit_cents')::bigint, (x.value ->> 'amount_cents')::bigint,
         coalesce((x.value ->> 'variable')::boolean, false)
  from jsonb_array_elements(v_quote -> 'lines') with ordinality x;

  update public.proposals x
  set current_version_id = v_version_id,
      current_version_no = p.current_version_no + 1,
      needs_reconfirmation = false,
      label = coalesce(nullif(btrim(p_payload ->> 'label'), ''), x.label)
  where x.id = v_proposal_id;

  update public.invitations x set status = 'proposed', responded_at = coalesce(x.responded_at, now())
  where x.id = i.id;

  -- Meter the first offer this venue makes on this request, exactly once.
  insert into public.usage_ledger (location_id, request_id, proposal_id, period_start, kind, quantity, idempotency_key, created_by)
  values (l.id, r.id, v_proposal_id, v_period, 'proposal', 1, 'proposal:' || r.id || ':' || l.id, v_uid)
  on conflict (idempotency_key) do nothing;

  perform private.enqueue_email(
    case when v_is_new then 'proposal_received' else 'proposal_revised' end, r.organizer_id,
    jsonb_build_object('request_id', r.id, 'proposal_id', v_proposal_id, 'occasion', r.occasion, 'venue_name', l.name),
    'proposal:' || v_version_id);
  perform private.audit('venue', case when v_is_new then 'proposal.submit' else 'proposal.revise' end,
    'proposal', v_proposal_id, r.id, l.id,
    jsonb_build_object('version_id', v_version_id, 'version_no', p.current_version_no + 1, 'total_cents', v.total_cents));

  return jsonb_build_object('proposal_id', v_proposal_id, 'version_id', v_version_id,
    'version_no', p.current_version_no + 1, 'duplicate', false);
end;
$$;

-- After the organizer edits the brief: "our offer still stands as written".
-- Publishes a copy of the current version against the new revision.
create or replace function public.reconfirm_proposal(p_proposal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  p public.proposals;
  r public.requests;
  cur public.proposal_versions;
  v_version_id uuid := gen_random_uuid();
begin
  select * into p from public.proposals x where x.id = p_proposal_id for update;
  if not found or not private.can_location(p.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  select * into r from public.requests q where q.id = p.request_id;
  if p.status <> 'submitted' or r.status <> 'open' then
    perform private.fail('proposal_not_editable');
  end if;
  if not p.needs_reconfirmation then
    return jsonb_build_object('proposal_id', p.id, 'version_id', p.current_version_id, 'duplicate', true);
  end if;

  select * into cur from public.proposal_versions x where x.id = p.current_version_id;
  if cur.expires_at <= now() then
    perform private.fail('proposal_expired');
  end if;
  if cur.date_option_id is not null and not exists (
    select 1 from public.request_date_options o where o.id = cur.date_option_id and o.removed_at is null
  ) then
    perform private.fail('date_no_longer_requested');
  end if;
  if r.headcount_max > cur.headcount_max or r.headcount_min < cur.headcount_min then
    perform private.fail('headcount_changed');
  end if;

  cur.id := v_version_id;
  cur.version_no := p.current_version_no + 1;
  cur.request_revision_no := r.revision_no;
  cur.availability_as_of := now();
  cur.idempotency_key := 'reconfirm:' || p.id || ':' || r.revision_no;
  cur.created_by := v_uid;
  cur.published_at := now();
  insert into public.proposal_versions select cur.*;

  insert into public.proposal_price_lines (version_id, position, kind, label, payer, quantity, unit_cents, amount_cents, is_variable)
  select v_version_id, pl.position, pl.kind, pl.label, pl.payer, pl.quantity, pl.unit_cents, pl.amount_cents, pl.is_variable
  from public.proposal_price_lines pl where pl.version_id = p.current_version_id;

  update public.proposals x
  set current_version_id = v_version_id, current_version_no = cur.version_no, needs_reconfirmation = false
  where x.id = p.id;

  perform private.enqueue_email('proposal_revised', r.organizer_id,
    jsonb_build_object('request_id', r.id, 'proposal_id', p.id, 'occasion', r.occasion,
      'venue_name', (select l.name from public.locations l where l.id = p.location_id), 'reconfirmed', true),
    'proposal:' || v_version_id);
  perform private.audit('venue', 'proposal.reconfirm', 'proposal', p.id, r.id, p.location_id,
    jsonb_build_object('version_id', v_version_id));
  return jsonb_build_object('proposal_id', p.id, 'version_id', v_version_id, 'duplicate', false);
end;
$$;

create or replace function public.withdraw_proposal(p_proposal_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proposals;
  r public.requests;
begin
  perform private.require_user();
  select x.request_id into r.id from public.proposals x where x.id = p_proposal_id;
  select * into r from public.requests q where q.id = r.id for update;
  select * into p from public.proposals x where x.id = p_proposal_id for update;
  if not found or not private.can_location(p.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  if p.status = 'withdrawn' then
    return;
  end if;
  if p.status = 'selected' then
    perform private.fail('decline_selection_instead');
  end if;
  if p.status <> 'submitted' then
    perform private.fail('proposal_not_editable');
  end if;

  update public.proposals x set status = 'withdrawn', status_reason = left(p_reason, 300) where x.id = p.id;

  perform private.enqueue_email('proposal_withdrawn', r.organizer_id,
    jsonb_build_object('request_id', r.id, 'proposal_id', p.id, 'occasion', r.occasion,
      'venue_name', (select l.name from public.locations l where l.id = p.location_id)),
    'proposal_withdrawn:' || p.id);
  perform private.audit('venue', 'proposal.withdraw', 'proposal', p.id, r.id, p.location_id,
    jsonb_build_object('reason', left(p_reason, 300)));

  -- The freed slot can go to another venue.
  if r.status = 'open' and r.response_deadline_at > now() then
    perform private.request_top_up(r.id, 'withdraw:' || p.id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Messaging: one private thread per request and venue
-- ---------------------------------------------------------------------------

create or replace function public.send_message(p_request_id uuid, p_location_id uuid, p_message_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  r public.requests;
  v_role text;
  v_thread uuid;
  v_inserted integer;
  v_inv public.invitations;
begin
  if p_message_id is null or length(btrim(coalesce(p_body, ''))) not between 1 and 4000 then
    perform private.fail('invalid_request', 'message');
  end if;
  select * into r from public.requests q where q.id = p_request_id;
  select * into v_inv from public.invitations i where i.request_id = p_request_id and i.location_id = p_location_id;
  if r.id is null or v_inv.id is null then
    perform private.fail('not_found');
  end if;

  if r.organizer_id = v_uid then
    v_role := 'organizer';
  elsif private.can_location(p_location_id, 'propose') then
    v_role := 'venue';
  else
    perform private.fail('not_found');
  end if;

  if r.status not in ('open', 'selected', 'booked') then
    perform private.fail('request_not_open');
  end if;

  select t.id into v_thread from public.threads t where t.request_id = p_request_id and t.location_id = p_location_id;
  if v_thread is null then
    -- Organizers cannot cold-message invited venues; the venue speaks first
    -- (a question or an offer).
    if v_role = 'organizer' and not exists (
      select 1 from public.proposals p where p.request_id = p_request_id and p.location_id = p_location_id and p.status <> 'voided'
    ) then
      perform private.fail('thread_not_open');
    end if;
    insert into public.threads (request_id, location_id) values (p_request_id, p_location_id)
    on conflict (request_id, location_id) do update set request_id = excluded.request_id
    returning id into v_thread;
  end if;

  insert into public.messages (id, thread_id, sender_role, sender_id, body)
  values (p_message_id, v_thread, v_role, v_uid, btrim(p_body))
  on conflict (id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return v_thread;
  end if;

  if v_role = 'organizer' then
    update public.threads t set organizer_read_at = now() where t.id = v_thread;
    perform private.enqueue_location_email(p_location_id, 'propose', 'message_new',
      jsonb_build_object('request_id', r.id, 'invitation_id', v_inv.id, 'location_id', p_location_id,
        'occasion', r.occasion, 'to', 'venue'),
      'message:' || p_message_id, false);
  else
    update public.threads t set venue_read_at = now() where t.id = v_thread;
    if v_inv.status = 'invited' then
      update public.invitations i set status = 'viewed', viewed_at = coalesce(i.viewed_at, now()) where i.id = v_inv.id;
    end if;
    perform private.enqueue_email('message_new', r.organizer_id,
      jsonb_build_object('request_id', r.id, 'location_id', p_location_id, 'occasion', r.occasion, 'to', 'organizer',
        'venue_name', (select l.name from public.locations l where l.id = p_location_id)),
      'message:' || p_message_id, false);
  end if;
  return v_thread;
end;
$$;

create or replace function public.mark_thread_read(p_thread_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.threads;
begin
  perform private.require_user();
  select * into t from public.threads x where x.id = p_thread_id;
  if not found then
    return;
  end if;
  if private.owns_request(t.request_id) then
    update public.threads x set organizer_read_at = now() where x.id = t.id;
  elsif private.can_location(t.location_id, 'view') then
    update public.threads x set venue_read_at = now() where x.id = t.id;
  end if;
end;
$$;

-- Register a file that was uploaded to the private bucket.
create or replace function public.add_attachment(
  p_location_id uuid,
  p_proposal_id uuid,
  p_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_id uuid;
begin
  perform private.require_location(p_location_id, 'propose');
  if split_part(p_storage_path, '/', 1) <> p_location_id::text or p_storage_path ~ '\.\.' then
    perform private.fail('invalid_request', 'path');
  end if;
  if p_proposal_id is not null and not exists (
    select 1 from public.proposals p where p.id = p_proposal_id and p.location_id = p_location_id
  ) then
    perform private.fail('not_found');
  end if;
  insert into public.attachments (location_id, proposal_id, storage_path, file_name, mime_type, size_bytes, created_by)
  values (p_location_id, p_proposal_id, p_storage_path, left(p_file_name, 200), p_mime_type, p_size_bytes, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.remove_attachment(p_attachment_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.attachments;
begin
  perform private.require_user();
  select * into a from public.attachments x where x.id = p_attachment_id;
  if not found or not private.can_location(a.location_id, 'propose') then
    perform private.fail('not_found');
  end if;
  delete from public.attachments x where x.id = a.id;
  return a.storage_path;
end;
$$;

grant execute on function public.pass_invitation(uuid, text) to authenticated;
grant execute on function public.snooze_invitation(uuid, integer) to authenticated;
grant execute on function public.submit_proposal(uuid, uuid, jsonb, text) to authenticated;
grant execute on function public.reconfirm_proposal(uuid) to authenticated;
grant execute on function public.withdraw_proposal(uuid, text) to authenticated;
grant execute on function public.send_message(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.mark_thread_read(uuid) to authenticated;
grant execute on function public.add_attachment(uuid, uuid, text, text, text, bigint) to authenticated;
grant execute on function public.remove_attachment(uuid) to authenticated;
