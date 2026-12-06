-- Organizer commands: publish, edit, extend, close and reopen a request.

create or replace function private.requirement_keys()
returns text[]
language sql
immutable
as $$
  select array[
    'wheelchair_access', 'av_equipment', 'kids_menu', 'outside_cake', 'outside_vendors',
    'full_bar', 'non_alcoholic_options', 'parking', 'quiet_space', 'outdoor_space'
  ];
$$;

-- The brief as a venue may see it: no organizer identity or contact details.
create or replace function private.brief_json(r public.requests)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id,
    'status', r.status,
    'revision_no', r.revision_no,
    'kind', r.kind,
    'occasion', r.occasion,
    'area_label', r.area_label,
    'place_id', r.place_id,
    'radius_km', r.radius_km,
    'time_zone', r.time_zone,
    'headcount_min', r.headcount_min,
    'headcount_max', r.headcount_max,
    'includes_minors', r.includes_minors,
    'participants', r.participants,
    'duration_minutes', r.duration_minutes,
    'dates_flexible', r.dates_flexible,
    'flexibility_note', r.flexibility_note,
    'budget_type', r.budget_type,
    'budget_cents', r.budget_cents,
    'budget_strict', r.budget_strict,
    'payer', r.payer,
    'seating', r.seating,
    'privacy', r.privacy,
    'privacy_required', r.privacy_required,
    'service_style', r.service_style,
    'separate_checks', r.separate_checks,
    'dietary_notes', r.dietary_notes,
    'activity_notes', r.activity_notes,
    'requirements', r.requirements,
    'notes', r.notes,
    'response_deadline_at', r.response_deadline_at,
    'published_at', r.published_at,
    'date_options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'local_date', o.local_date,
        'start_time', to_char(o.start_time, 'HH24:MI'),
        'starts_at', o.starts_at
      ) order by o.starts_at)
      from public.request_date_options o
      where o.request_id = r.id and o.removed_at is null
    ), '[]'::jsonb)
  );
$$;

-- Checks a brief payload and returns it as a typed row (only brief columns are
-- trustworthy; lifecycle columns are ignored by callers).
create or replace function private.parse_request_payload(p_payload jsonb)
returns public.requests
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.requests;
  v_place record;
  v_item jsonb;
  v_keys text[] := '{}';
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    perform private.fail('invalid_request', 'payload');
  end if;

  v := jsonb_populate_record(null::public.requests, p_payload - 'requirements');

  select p.id, p.name, p.lat, p.lng, a.id as area_id, a.time_zone, a.accepting_requests, a.name as area_name
    into v_place
  from public.area_places p
  join public.service_areas a on a.id = p.service_area_id
  where p.id = v.place_id;

  if not found then
    perform private.fail('invalid_request', 'place');
  end if;
  if not v_place.accepting_requests then
    perform private.fail('area_not_open');
  end if;

  v.service_area_id := v_place.area_id;
  v.area_label := v_place.name;
  v.lat := v_place.lat;
  v.lng := v_place.lng;
  v.time_zone := v_place.time_zone;
  v.radius_km := coalesce(v.radius_km, 16);
  v.duration_minutes := coalesce(v.duration_minutes, 120);
  v.includes_minors := coalesce(v.includes_minors, false);
  v.dates_flexible := coalesce(v.dates_flexible, false);
  v.budget_type := coalesce(v.budget_type, 'none');
  v.budget_strict := coalesce(v.budget_strict, false) and v.budget_type <> 'none';
  v.seating := coalesce(v.seating, 'any');
  v.privacy := coalesce(v.privacy, 'shared_ok');
  v.privacy_required := coalesce(v.privacy_required, false) and v.privacy <> 'shared_ok';
  v.service_style := coalesce(v.service_style, 'any');
  v.separate_checks := coalesce(v.separate_checks, false);
  v.occasion := btrim(coalesce(v.occasion, ''));
  v.notes := nullif(btrim(coalesce(v.notes, '')), '');
  v.dietary_notes := nullif(btrim(coalesce(v.dietary_notes, '')), '');
  v.activity_notes := nullif(btrim(coalesce(v.activity_notes, '')), '');
  v.flexibility_note := nullif(btrim(coalesce(v.flexibility_note, '')), '');
  v.source := nullif(left(btrim(coalesce(v.source, '')), 80), '');

  if v.budget_type = 'none' then
    v.budget_cents := null;
  end if;
  if v.kind is null or v.payer is null or v.headcount_min is null or v.headcount_max is null or length(v.occasion) < 2 then
    perform private.fail('invalid_request', 'required');
  end if;
  if v.kind = 'meal' then
    v.participants := null;
  end if;

  -- Requirements: known keys, each once, with a level.
  v.requirements := '[]'::jsonb;
  if jsonb_typeof(p_payload -> 'requirements') = 'array' then
    for v_item in select * from jsonb_array_elements(p_payload -> 'requirements') loop
      if jsonb_typeof(v_item) <> 'object'
         or (v_item ->> 'key') is null or (v_item ->> 'level') is null
         or not ((v_item ->> 'key') = any (private.requirement_keys()))
         or (v_item ->> 'level') not in ('must', 'prefer')
         or (v_item ->> 'key') = any (v_keys) then
        perform private.fail('invalid_request', 'requirements');
      end if;
      v_keys := array_append(v_keys, (v_item ->> 'key')::text);
      v.requirements := v.requirements || jsonb_build_array(jsonb_build_object('key', v_item ->> 'key', 'level', v_item ->> 'level'));
    end loop;
  end if;

  return v;
end;
$$;

-- Reads `date_options` from a payload: [{ "local_date": "2027-01-15", "start_time": "18:30" }]
create or replace function private.parse_date_options(p_payload jsonb, p_time_zone text)
returns table (local_date date, start_time time, starts_at timestamptz, pos integer)
language plpgsql
stable
as $$
declare
  v_count integer;
begin
  if jsonb_typeof(p_payload -> 'date_options') is distinct from 'array' then
    perform private.fail('invalid_request', 'date_options');
  end if;
  v_count := jsonb_array_length(p_payload -> 'date_options');
  if v_count < 1 or v_count > 5 then
    perform private.fail('invalid_request', 'date_options');
  end if;

  return query
  select d.local_date, d.start_time, d.starts_at, (row_number() over (order by d.starts_at))::integer
  from (
    select distinct
      (o.value ->> 'local_date')::date as local_date,
      (o.value ->> 'start_time')::time as start_time,
      -- Interpret the wall time in the venue-local zone. Postgres resolves
      -- daylight-saving gaps and overlaps deterministically.
      (((o.value ->> 'local_date')::date + (o.value ->> 'start_time')::time) at time zone p_time_zone) as starts_at
    from jsonb_array_elements(p_payload -> 'date_options') as o(value)
  ) d;
end;
$$;

create or replace function private.response_deadline(p_earliest_start timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select least(now() + make_interval(hours => (private.settings()).response_window_hours), p_earliest_start - interval '6 hours');
$$;

-- ---------------------------------------------------------------------------
-- publish_request
-- ---------------------------------------------------------------------------

create or replace function public.publish_request(p_payload jsonb, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v public.requests;
  v_id uuid;
  v_earliest timestamptz;
  v_deadline timestamptz;
  v_referrer uuid;
begin
  if not private.is_verified() then
    perform private.fail('email_not_verified');
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 80 then
    perform private.fail('invalid_request', 'idempotency_key');
  end if;

  -- Publishing the same draft twice returns the first request.
  select r.id into v_id from public.requests r
  where r.organizer_id = v_uid and r.idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('request_id', v_id, 'duplicate', true);
  end if;

  v := private.parse_request_payload(p_payload);

  select min(d.starts_at) into v_earliest from private.parse_date_options(p_payload, v.time_zone) d;
  if v_earliest < now() + interval '12 hours' then
    perform private.fail('date_too_soon');
  end if;
  if exists (select 1 from private.parse_date_options(p_payload, v.time_zone) d where d.starts_at > now() + interval '540 days') then
    perform private.fail('date_too_far');
  end if;
  v_deadline := private.response_deadline(v_earliest);

  if (select count(*) from public.requests r where r.organizer_id = v_uid and r.status in ('open', 'selected')) >= 5 then
    perform private.fail('too_many_open_requests');
  end if;

  select l.id into v_referrer from public.locations l
  where l.referral_code = nullif(p_payload ->> 'referral_code', '');

  insert into public.requests (
    organizer_id, kind, occasion, service_area_id, place_id, area_label, lat, lng, radius_km, time_zone,
    headcount_min, headcount_max, includes_minors, participants, duration_minutes, dates_flexible, flexibility_note,
    budget_type, budget_cents, budget_strict, payer, seating, privacy, privacy_required, service_style,
    separate_checks, dietary_notes, activity_notes, requirements, notes, response_deadline_at,
    source, referred_by_location_id, idempotency_key
  ) values (
    v_uid, v.kind, v.occasion, v.service_area_id, v.place_id, v.area_label, v.lat, v.lng, v.radius_km, v.time_zone,
    v.headcount_min, v.headcount_max, v.includes_minors, v.participants, v.duration_minutes, v.dates_flexible, v.flexibility_note,
    v.budget_type, v.budget_cents, v.budget_strict, v.payer, v.seating, v.privacy, v.privacy_required, v.service_style,
    v.separate_checks, v.dietary_notes, v.activity_notes, v.requirements, v.notes, v_deadline,
    v.source, v_referrer, p_idempotency_key
  )
  on conflict (organizer_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    -- A concurrent duplicate publish won the race.
    select r.id into v_id from public.requests r
    where r.organizer_id = v_uid and r.idempotency_key = p_idempotency_key;
    return jsonb_build_object('request_id', v_id, 'duplicate', true);
  end if;

  insert into public.request_date_options (request_id, local_date, start_time, starts_at, position)
  select v_id, d.local_date, d.start_time, d.starts_at, d.pos
  from private.parse_date_options(p_payload, v.time_zone) d;

  insert into public.request_revisions (request_id, revision_no, snapshot, created_by)
  select v_id, 1, private.brief_json(r), v_uid from public.requests r where r.id = v_id;

  -- The dispatch job is created in the same transaction as the request.
  perform private.enqueue_job('dispatch_wave', jsonb_build_object('request_id', v_id), 'dispatch:' || v_id || ':publish');
  perform private.enqueue_email('request_published', v_uid,
    jsonb_build_object('request_id', v_id, 'occasion', v.occasion, 'deadline', v_deadline, 'time_zone', v.time_zone),
    'request_published:' || v_id);
  perform private.audit('organizer', 'request.publish', 'request', v_id, v_id, null,
    jsonb_build_object('kind', v.kind, 'source', v.source, 'referred', v_referrer is not null));

  return jsonb_build_object('request_id', v_id, 'duplicate', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- edit_request: a material change creates a new revision and flags offers
-- ---------------------------------------------------------------------------

create or replace function public.edit_request(p_request_id uuid, p_payload jsonb, p_expected_revision integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  r public.requests;
  v public.requests;
  v_changed text[] := '{}';
  v_dates_changed boolean;
  v_earliest timestamptz;
  v_material boolean;
  v_revision integer;
  v_prop record;
begin
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found or r.organizer_id <> v_uid then
    perform private.fail('not_found');
  end if;
  if r.status <> 'open' then
    perform private.fail('request_not_editable');
  end if;
  if r.revision_no <> p_expected_revision then
    perform private.fail('stale_revision');
  end if;

  v := private.parse_request_payload(p_payload);

  select exists (
    (select d.local_date, d.start_time from private.parse_date_options(p_payload, v.time_zone) d
     except
     select o.local_date, o.start_time from public.request_date_options o where o.request_id = r.id and o.removed_at is null)
    union all
    (select o.local_date, o.start_time from public.request_date_options o where o.request_id = r.id and o.removed_at is null
     except
     select d.local_date, d.start_time from private.parse_date_options(p_payload, v.time_zone) d)
  ) into v_dates_changed;

  select min(d.starts_at) into v_earliest from private.parse_date_options(p_payload, v.time_zone) d;
  if v_dates_changed and v_earliest < now() + interval '12 hours' then
    perform private.fail('date_too_soon');
  end if;

  if v.kind <> r.kind then v_changed := array_append(v_changed, 'kind'::text); end if;
  if v.place_id <> r.place_id or v.radius_km <> r.radius_km then v_changed := array_append(v_changed, 'location'::text); end if;
  if v.headcount_min <> r.headcount_min or v.headcount_max <> r.headcount_max
     or v.includes_minors <> r.includes_minors or v.participants is distinct from r.participants then
    v_changed := array_append(v_changed, 'guests'::text);
  end if;
  if v.duration_minutes <> r.duration_minutes or v.dates_flexible <> r.dates_flexible or v_dates_changed then
    v_changed := array_append(v_changed, 'dates'::text);
  end if;
  if v.budget_type <> r.budget_type or v.budget_cents is distinct from r.budget_cents
     or v.budget_strict <> r.budget_strict or v.payer <> r.payer then
    v_changed := array_append(v_changed, 'budget'::text);
  end if;
  if v.seating <> r.seating or v.privacy <> r.privacy or v.privacy_required <> r.privacy_required
     or v.service_style <> r.service_style or v.separate_checks <> r.separate_checks then
    v_changed := array_append(v_changed, 'setup'::text);
  end if;
  if v.requirements <> r.requirements or v.dietary_notes is distinct from r.dietary_notes
     or v.activity_notes is distinct from r.activity_notes then
    v_changed := array_append(v_changed, 'requirements'::text);
  end if;

  v_material := cardinality(v_changed) > 0;
  v_revision := r.revision_no + case when v_material then 1 else 0 end;

  update public.requests q set
    kind = v.kind, occasion = v.occasion, service_area_id = v.service_area_id, place_id = v.place_id,
    area_label = v.area_label, lat = v.lat, lng = v.lng, radius_km = v.radius_km, time_zone = v.time_zone,
    headcount_min = v.headcount_min, headcount_max = v.headcount_max, includes_minors = v.includes_minors,
    participants = v.participants, duration_minutes = v.duration_minutes, dates_flexible = v.dates_flexible,
    flexibility_note = v.flexibility_note, budget_type = v.budget_type, budget_cents = v.budget_cents,
    budget_strict = v.budget_strict, payer = v.payer, seating = v.seating, privacy = v.privacy,
    privacy_required = v.privacy_required, service_style = v.service_style, separate_checks = v.separate_checks,
    dietary_notes = v.dietary_notes, activity_notes = v.activity_notes, requirements = v.requirements,
    notes = v.notes, revision_no = v_revision,
    response_deadline_at = case
      when v_dates_changed then least(greatest(q.response_deadline_at, now() + interval '24 hours'), v_earliest - interval '6 hours')
      else q.response_deadline_at
    end
  where q.id = r.id;

  if v_dates_changed then
    update public.request_date_options o set removed_at = now()
    where o.request_id = r.id and o.removed_at is null
      and not exists (
        select 1 from private.parse_date_options(p_payload, v.time_zone) d
        where d.local_date = o.local_date and d.start_time = o.start_time
      );
    insert into public.request_date_options (request_id, local_date, start_time, starts_at, position)
    select r.id, d.local_date, d.start_time, d.starts_at, d.pos
    from private.parse_date_options(p_payload, v.time_zone) d
    where not exists (
      select 1 from public.request_date_options o
      where o.request_id = r.id and o.removed_at is null and o.local_date = d.local_date and o.start_time = d.start_time
    );
  end if;

  if v_material then
    insert into public.request_revisions (request_id, revision_no, snapshot, changed_fields, created_by)
    select r.id, v_revision, private.brief_json(q), v_changed, v_uid from public.requests q where q.id = r.id;

    -- Live offers were written for the old brief: they need the venue's reconfirmation.
    for v_prop in
      update public.proposals p set needs_reconfirmation = true
      where p.request_id = r.id and p.status = 'submitted'
      returning p.id, p.location_id
    loop
      perform private.enqueue_location_email(v_prop.location_id, 'propose', 'request_edited',
        jsonb_build_object('request_id', r.id, 'proposal_id', v_prop.id, 'location_id', v_prop.location_id,
          'occasion', v.occasion, 'changed', to_jsonb(v_changed)),
        'request_edited:' || v_prop.id || ':' || v_revision);
    end loop;

    -- A broader brief may fit venues that were excluded before.
    perform private.enqueue_job('dispatch_wave', jsonb_build_object('request_id', r.id), 'dispatch:' || r.id || ':rev' || v_revision);
  end if;

  perform private.audit('organizer', 'request.edit', 'request', r.id, r.id, null,
    jsonb_build_object('material', v_material, 'changed', to_jsonb(v_changed), 'revision_no', v_revision));

  return jsonb_build_object('revision_no', v_revision, 'material', v_material, 'changed_fields', to_jsonb(v_changed));
end;
$$;

-- ---------------------------------------------------------------------------
-- Ending a request (shared by withdraw, close, expire and admin actions)
-- ---------------------------------------------------------------------------

create or replace function private.end_request(p_request_id uuid, p_status text, p_reason text, p_actor_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.requests;
  v_prop record;
begin
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found then
    perform private.fail('not_found');
  end if;
  if r.status not in ('open', 'selected') then
    perform private.fail('request_not_open');
  end if;

  update public.selections s set status = 'withdrawn', resolved_at = now(), resolution_reason = p_status
  where s.request_id = r.id and s.status = 'pending';

  for v_prop in
    update public.proposals p set status = 'closed', status_reason = p_status
    where p.request_id = r.id and p.status in ('submitted', 'selected')
    returning p.id, p.location_id
  loop
    perform private.enqueue_location_email(v_prop.location_id, 'propose', 'proposal_closed',
      jsonb_build_object('request_id', r.id, 'proposal_id', v_prop.id, 'location_id', v_prop.location_id,
        'occasion', r.occasion, 'reason', p_status),
      'proposal_closed:' || v_prop.id || ':' || p_status);
  end loop;

  update public.invitations i set status = 'closed'
  where i.request_id = r.id and i.status in ('invited', 'viewed', 'snoozed', 'proposed');

  update public.requests q set status = p_status, closed_at = now(), closed_reason = p_reason
  where q.id = r.id;

  perform private.audit(p_actor_role, 'request.' || p_status, 'request', r.id, r.id, null, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.close_request(p_request_id uuid, p_outcome text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_user();
  if not private.owns_request(p_request_id) then
    perform private.fail('not_found');
  end if;
  if p_outcome not in ('withdrawn', 'closed_elsewhere') then
    perform private.fail('invalid_request', 'outcome');
  end if;
  perform private.end_request(p_request_id, p_outcome, left(p_reason, 300), 'organizer');
end;
$$;

-- Give venues more time. Also revives a request that expired without offers.
create or replace function public.extend_request(p_request_id uuid, p_hours integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  r public.requests;
  v_latest timestamptz;
  v_deadline timestamptz;
begin
  if p_hours is null or p_hours not between 1 and 168 then
    perform private.fail('invalid_request', 'hours');
  end if;
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found or r.organizer_id <> v_uid then
    perform private.fail('not_found');
  end if;
  if r.status not in ('open', 'expired') then
    perform private.fail('request_not_open');
  end if;

  select max(o.starts_at) - interval '6 hours' into v_latest
  from public.request_date_options o where o.request_id = r.id and o.removed_at is null;

  v_deadline := least(greatest(r.response_deadline_at, now()) + make_interval(hours => p_hours), v_latest);
  if v_deadline is null or v_deadline <= now() + interval '30 minutes' then
    perform private.fail('cannot_extend');
  end if;

  update public.requests q
  set response_deadline_at = v_deadline, status = 'open', closed_at = null, closed_reason = null
  where q.id = r.id;

  if r.status = 'expired' then
    update public.invitations i set status = 'invited'
    where i.request_id = r.id and i.status = 'closed'
      and not exists (select 1 from public.proposals p where p.invitation_id = i.id);
  end if;

  perform private.enqueue_job('dispatch_wave', jsonb_build_object('request_id', r.id),
    'dispatch:' || r.id || ':extend:' || to_char(v_deadline, 'YYYYMMDDHH24MI'));
  perform private.audit('organizer', 'request.extend', 'request', r.id, r.id, null, jsonb_build_object('deadline', v_deadline));
  return v_deadline;
end;
$$;

-- After a confirmed booking is cancelled the organizer can look again.
create or replace function public.reopen_request(p_request_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  r public.requests;
  v_earliest timestamptz;
  v_deadline timestamptz;
  v_inv record;
begin
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found or r.organizer_id <> v_uid then
    perform private.fail('not_found');
  end if;
  if r.status not in ('cancelled', 'withdrawn', 'closed_elsewhere') then
    perform private.fail('request_not_reopenable');
  end if;

  select min(o.starts_at) into v_earliest
  from public.request_date_options o
  where o.request_id = r.id and o.removed_at is null and o.starts_at > now() + interval '12 hours';
  if v_earliest is null then
    perform private.fail('date_too_soon');
  end if;
  v_deadline := private.response_deadline(v_earliest);

  update public.requests q
  set status = 'open', closed_at = null, closed_reason = null, response_deadline_at = v_deadline
  where q.id = r.id;

  -- Venues that were closed out may respond again with a fresh offer.
  for v_inv in
    update public.invitations i set status = 'invited', responded_at = null
    where i.request_id = r.id and i.status = 'closed'
    returning i.id, i.location_id
  loop
    perform private.enqueue_location_email(v_inv.location_id, 'propose', 'opportunity_new',
      jsonb_build_object('request_id', r.id, 'invitation_id', v_inv.id, 'location_id', v_inv.location_id,
        'occasion', r.occasion, 'deadline', v_deadline, 'time_zone', r.time_zone, 'reopened', true),
      'opportunity_reopened:' || v_inv.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'), false);
  end loop;

  perform private.enqueue_job('dispatch_wave', jsonb_build_object('request_id', r.id),
    'dispatch:' || r.id || ':reopen:' || to_char(now(), 'YYYYMMDDHH24MI'));
  perform private.audit('organizer', 'request.reopen', 'request', r.id, r.id, null, '{}'::jsonb);
  return v_deadline;
end;
$$;

-- Organizers waiting for an area to open.
create or replace function public.join_waitlist(p_email text, p_area_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.service_areas a where a.slug = p_area_slug) then
    perform private.fail('invalid_request', 'area');
  end if;
  insert into public.waitlist (email, area_slug)
  values (lower(btrim(p_email)), p_area_slug)
  on conflict (email, area_slug) do nothing;
end;
$$;

grant execute on function public.publish_request(jsonb, text) to authenticated;
grant execute on function public.edit_request(uuid, jsonb, integer) to authenticated;
grant execute on function public.close_request(uuid, text, text) to authenticated;
grant execute on function public.extend_request(uuid, integer) to authenticated;
grant execute on function public.reopen_request(uuid) to authenticated;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
