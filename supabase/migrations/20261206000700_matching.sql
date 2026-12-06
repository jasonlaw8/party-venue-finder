-- Matching: decide which venues are invited to a request, in waves.
--
-- Rules (HANDOFF section 5):
--   * Hard filters: geography, service type, capacity, privacy, age policy,
--     must-have requirements, a feasible date, and budget only where the
--     venue has stated a minimum and the organizer's cap is strict.
--   * Unknown facts never prove a fit. A must-have with an unknown answer is
--     passed to the venue as "needs verification".
--   * Eligible spaces are ranked, collapsed to one per venue, and the top
--     `wave_size` venues are invited. One slot per wave is reserved for a
--     newly verified venue when one is eligible.
--   * Every decision is written to `match_log`.
--   * Paid status is not an input anywhere in this file.

create or replace function private.evaluate_space(
  r public.requests,
  l public.locations,
  s public.spaces,
  p_now timestamptz,
  out eligible boolean,
  out reasons jsonb,
  out exclusions jsonb,
  out needs text[],
  out score numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_in text[] := '{}';
  v_out text[] := '{}';
  v_needs text[] := '{}';
  v_score numeric := 10;
  v_capacity integer;
  v_people integer;
  v_req jsonb;
  v_state text;
  v_total_options integer;
  v_notice_ok integer;
  v_feasible integer;
  v_budget_total bigint;
  v_distance double precision;
  v_has_windows boolean;
begin
  -- Service type
  if r.kind = 'meal' and not s.offers_meal then
    v_out := array_append(v_out, 'no_meal_service'::text);
  elsif r.kind = 'activity' and not s.offers_activity then
    v_out := array_append(v_out, 'no_activity'::text);
  end if;

  -- Capacity: seated, standing or active players, depending on the brief
  if r.kind = 'activity' or (r.kind = 'either' and s.offers_activity and not s.offers_meal) then
    v_people := coalesce(r.participants, r.headcount_max);
    v_capacity := s.active_capacity;
    if v_capacity is not null and r.headcount_max > greatest(coalesce(s.seated_capacity, 0), coalesce(s.standing_capacity, 0), v_capacity) then
      v_out := array_append(v_out, 'over_capacity'::text);
    end if;
  elsif r.seating = 'standing' then
    v_people := r.headcount_max;
    v_capacity := coalesce(s.standing_capacity, s.seated_capacity);
  else
    v_people := r.headcount_max;
    v_capacity := s.seated_capacity;
  end if;

  if v_capacity is null then
    v_out := array_append(v_out, 'capacity_unknown'::text);
  elsif v_people > v_capacity then
    v_out := array_append(v_out, 'over_capacity'::text);
  else
    v_in := array_append(v_in, 'capacity_fits'::text);
    v_score := v_score + 3 * (v_people::numeric / v_capacity);
  end if;
  if s.min_guests > r.headcount_max then
    v_out := array_append(v_out, 'below_space_minimum'::text);
  end if;

  -- Privacy
  if r.privacy = 'private_room' then
    if s.kind in ('private_room', 'full_venue') then
      v_in := array_append(v_in, 'private_space'::text);
      v_score := v_score + 3;
    elsif r.privacy_required then
      v_out := array_append(v_out, 'not_private'::text);
    else
      v_in := array_append(v_in, 'alternative_to_private_room'::text);
    end if;
  elsif r.privacy = 'semi_private' then
    if s.kind in ('semi_private', 'private_room', 'full_venue') then
      v_in := array_append(v_in, 'semi_private_space'::text);
      v_score := v_score + 2;
    elsif r.privacy_required then
      v_out := array_append(v_out, 'not_private'::text);
    else
      v_in := array_append(v_in, 'alternative_to_semi_private'::text);
    end if;
  end if;

  -- Age rules
  if r.includes_minors then
    if l.age_policy = 'adults_only' then
      v_out := array_append(v_out, 'age_restricted'::text);
    elsif l.age_policy = 'minors_until_evening' then
      v_needs := array_append(v_needs, 'minors_at_event_time'::text);
    else
      v_in := array_append(v_in, 'all_ages'::text);
    end if;
  end if;

  -- Requirements
  for v_req in select * from jsonb_array_elements(r.requirements) loop
    v_state := private.feature_state(l.features, s.features, v_req ->> 'key');
    if v_req ->> 'level' = 'must' then
      if v_state = 'no' then
        v_out := array_append(v_out, ('missing_' || (v_req ->> 'key'))::text);
      elsif v_state = 'unknown' then
        v_needs := array_append(v_needs, (v_req ->> 'key')::text);
      else
        v_in := array_append(v_in, ('has_' || (v_req ->> 'key'))::text);
      end if;
    elsif v_state = 'yes' then
      v_in := array_append(v_in, ('has_' || (v_req ->> 'key'))::text);
      v_score := v_score + 1;
    end if;
  end loop;

  -- Dates: lead time, blackout dates and service windows
  select exists (
    select 1 from public.service_windows w
    where w.location_id = l.id and (w.space_id is null or w.space_id = s.id)
  ) into v_has_windows;

  select
    count(*),
    count(*) filter (where o.starts_at >= p_now + make_interval(hours => l.min_notice_hours)),
    count(*) filter (
      where o.starts_at >= p_now + make_interval(hours => l.min_notice_hours)
        and not exists (
          select 1 from public.blackouts b
          where b.location_id = l.id and (b.space_id is null or b.space_id = s.id)
            and o.local_date between b.start_date and b.end_date
        )
        and (
          not v_has_windows
          or exists (
            select 1 from public.service_windows w
            where w.location_id = l.id and (w.space_id is null or w.space_id = s.id)
              and w.weekday = extract(dow from o.local_date)::integer
              and o.start_time >= w.start_time
              and (w.end_time <= w.start_time or o.start_time < w.end_time)
          )
        )
    )
  into v_total_options, v_notice_ok, v_feasible
  from public.request_date_options o
  where o.request_id = r.id and o.removed_at is null and o.starts_at > p_now;

  if v_total_options = 0 then
    v_out := array_append(v_out, 'no_future_date'::text);
  elsif v_feasible > 0 then
    v_in := array_append(v_in, 'date_available'::text);
  elsif v_notice_ok = 0 then
    v_out := array_append(v_out, 'insufficient_notice'::text);
  elsif r.dates_flexible then
    v_in := array_append(v_in, 'alternative_date_possible'::text);
    v_score := v_score - 1;
  else
    v_out := array_append(v_out, 'no_feasible_date'::text);
  end if;

  -- Budget: only a stated minimum against a strict cap can exclude.
  if r.budget_strict and r.budget_cents is not null and r.payer <> 'guests' then
    v_budget_total := case r.budget_type when 'per_person' then r.budget_cents * r.headcount_max else r.budget_cents end;
    if s.fb_minimum_cents is not null then
      if s.fb_minimum_cents + coalesce(s.room_fee_cents, 0) > v_budget_total then
        v_out := array_append(v_out, 'minimum_over_budget'::text);
      else
        v_in := array_append(v_in, 'minimum_within_budget'::text);
      end if;
    end if;
  end if;

  -- Ranking inputs: distance and response history
  v_distance := private.haversine_km(r.lat, r.lng, l.lat, l.lng);
  v_score := v_score - 2 * least(1, v_distance / r.radius_km);

  v_score := v_score + coalesce((
    select case when count(*) >= 3
      then 4.0 * count(*) filter (where i.status in ('proposed', 'passed')) / count(*)
      else 2.0 end
    from public.invitations i
    where i.location_id = l.id and i.invited_at > p_now - interval '90 days' and i.invited_at < p_now - interval '2 days'
  ), 2.0);

  eligible := cardinality(v_out) = 0;
  reasons := to_jsonb(v_in);
  exclusions := to_jsonb(v_out);
  needs := v_needs;
  score := round(v_score, 3);
end;
$$;

-- How many different venues currently have a live offer on this request.
create or replace function private.live_offer_count(p_request_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct p.location_id)::integer
  from public.proposals p
  where p.request_id = p_request_id and p.status in ('submitted', 'selected', 'booked');
$$;

-- Invite the next wave of venues. Returns how many were invited.
create or replace function private.dispatch_wave(p_request_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.requests;
  v_settings public.platform_settings := private.settings();
  v_now timestamptz := now();
  v_wave integer;
  v_invited integer := 0;
  v_open integer;
  v_slots integer;
  v_candidate record;
  v_newcomer uuid;
  v_inv_id uuid;
  v_evaluated integer := 0;
begin
  select * into r from public.requests q where q.id = p_request_id for update;
  if not found or r.status <> 'open' or r.response_deadline_at <= v_now or r.is_spam then
    return 0;
  end if;

  -- Enough venues are already working on it.
  select count(*) into v_open from public.invitations i
  where i.request_id = r.id and i.status in ('invited', 'viewed', 'snoozed');
  v_slots := v_settings.wave_size - v_open;
  if private.live_offer_count(r.id) >= v_settings.max_offers or v_slots <= 0 then
    return 0;
  end if;

  v_wave := r.waves_sent + 1;

  create temporary table if not exists pg_temp.wave_candidates (
    location_id uuid primary key,
    space_id uuid,
    eligible boolean,
    reasons jsonb,
    exclusions jsonb,
    needs text[],
    score numeric,
    is_new boolean
  ) on commit drop;
  truncate pg_temp.wave_candidates;

  -- Best space per venue: eligible first, then highest score.
  insert into pg_temp.wave_candidates
  select distinct on (l.id)
    l.id, s.id, e.eligible, e.reasons, e.exclusions, e.needs, e.score,
    (l.verified_at > v_now - interval '30 days'
      or (select count(*) from public.invitations i where i.location_id = l.id) < 3)
  from public.locations l
  join public.spaces s on s.location_id = l.id and s.active
  cross join lateral private.evaluate_space(r, l, s, v_now) e
  where l.service_area_id = r.service_area_id
    and private.location_is_live(l)
    and private.haversine_km(r.lat, r.lng, l.lat, l.lng) <= r.radius_km
    and not exists (select 1 from public.invitations i where i.request_id = r.id and i.location_id = l.id)
  order by l.id, e.eligible desc, e.score desc;

  select count(*) into v_evaluated from pg_temp.wave_candidates;

  -- Reserve one slot for the best newly verified venue, if it would not
  -- already make the cut on score.
  select c.location_id into v_newcomer
  from pg_temp.wave_candidates c
  where c.eligible and c.is_new
  order by c.score desc, c.location_id
  limit 1;

  for v_candidate in
    with ranked as (
      select c.*, row_number() over (order by c.score desc, c.location_id) as rn
      from pg_temp.wave_candidates c
      where c.eligible
    )
    select * from ranked
    where rn <= case
        when v_newcomer is not null and not exists (
          select 1 from ranked x where x.location_id = v_newcomer and x.rn <= v_slots
        ) then v_slots - 1
        else v_slots
      end
      or location_id = v_newcomer
    order by rn
    limit v_slots
  loop
    insert into public.invitations (request_id, location_id, space_id, wave, reasons, needs_verification, score)
    values (r.id, v_candidate.location_id, v_candidate.space_id, v_wave, v_candidate.reasons, v_candidate.needs, v_candidate.score)
    on conflict (request_id, location_id) do nothing
    returning id into v_inv_id;

    if v_inv_id is not null then
      v_invited := v_invited + 1;
      perform private.enqueue_location_email(v_candidate.location_id, 'propose', 'opportunity_new',
        jsonb_build_object(
          'request_id', r.id, 'invitation_id', v_inv_id, 'location_id', v_candidate.location_id,
          'occasion', r.occasion, 'area_label', r.area_label,
          'headcount_min', r.headcount_min, 'headcount_max', r.headcount_max,
          'deadline', r.response_deadline_at, 'time_zone', r.time_zone),
        'opportunity_new:' || v_inv_id, false);
    end if;
  end loop;

  insert into public.match_log (request_id, wave, location_id, space_id, eligible, invited, reasons, exclusions, score)
  select r.id, v_wave, c.location_id, c.space_id, c.eligible,
         exists (select 1 from public.invitations i where i.request_id = r.id and i.location_id = c.location_id and i.wave = v_wave),
         c.reasons, c.exclusions, c.score
  from pg_temp.wave_candidates c;

  update public.requests q set waves_sent = v_wave, last_wave_at = v_now where q.id = r.id;

  -- Check again later in case coverage is thin.
  perform private.enqueue_job('wave_check', jsonb_build_object('request_id', r.id),
    'wave_check:' || r.id || ':' || v_wave,
    v_now + make_interval(hours => v_settings.wave_interval_hours));

  -- Nobody at all could be invited: tell the organizer right away.
  if v_invited = 0 and not exists (select 1 from public.invitations i where i.request_id = r.id) then
    perform private.enqueue_email('request_no_match', r.organizer_id,
      jsonb_build_object('request_id', r.id, 'occasion', r.occasion),
      'request_no_match:' || r.id || ':' || r.revision_no);
  end if;

  perform private.audit('system', 'request.wave', 'request', r.id, r.id, null,
    jsonb_build_object('wave', v_wave, 'evaluated', v_evaluated, 'invited', v_invited));
  return v_invited;
end;
$$;

-- Called when a venue passes or withdraws: top up straight away if the
-- request no longer has enough venues working on it.
create or replace function private.request_top_up(p_request_id uuid, p_trigger text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.platform_settings := private.settings();
  v_open integer;
begin
  select count(*) into v_open from public.invitations i
  where i.request_id = p_request_id and i.status in ('invited', 'viewed', 'snoozed');
  if v_open + private.live_offer_count(p_request_id) < v_settings.max_offers then
    perform private.enqueue_job('dispatch_wave', jsonb_build_object('request_id', p_request_id),
      'dispatch:' || p_request_id || ':' || p_trigger);
  end if;
end;
$$;
