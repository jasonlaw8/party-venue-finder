-- Local development and test data. Everything here is fictional.
-- Applied by `supabase db reset` (and by tests/db/reset.sh with SEED=1).
-- NEVER run this against the production project.
--
-- Sign in locally with any of these addresses; the 6-digit code arrives in
-- Mailpit at http://127.0.0.1:54324.
--
--   admin@example.com      platform admin
--   organizer@example.com  an organizer with one open request
--   cedar@example.com      owner of Cedar & Salt Kitchen (restaurant, Beaverton)
--   taproom@example.com    owner of Tualatin Valley Taproom (brewery, Hillsboro)
--   lanes@example.com      owner of Rose City Lanes (bowling + party room, Inner Southeast)

do $seed$
declare
  v_admin uuid := '00000000-0000-4000-8000-000000000001';
  v_organizer uuid := '00000000-0000-4000-8000-000000000002';
  v_cedar uuid := '00000000-0000-4000-8000-000000000003';
  v_taproom uuid := '00000000-0000-4000-8000-000000000004';
  v_lanes uuid := '00000000-0000-4000-8000-000000000005';
  v_user record;
  v_venue record;
  v_result jsonb;
  v_location uuid;
  v_claim uuid;
  v_date date := (now() at time zone 'America/Los_Angeles')::date + 21;
begin
  -- 1. People -----------------------------------------------------------------
  for v_user in
    select * from (values
      (v_admin, 'admin@example.com', 'Avery Admin'),
      (v_organizer, 'organizer@example.com', 'Olive Organizer'),
      (v_cedar, 'cedar@example.com', 'Casey Cedar'),
      (v_taproom, 'taproom@example.com', 'Terry Taproom'),
      (v_lanes, 'lanes@example.com', 'Lane Bowler')
    ) as t(id, email, full_name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user.id, 'authenticated', 'authenticated', v_user.email, '', now(),
      '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', v_user.full_name), now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), v_user.id, v_user.id::text,
      jsonb_build_object('sub', v_user.id::text, 'email', v_user.email, 'email_verified', true),
      'email', now(), now(), now()
    );
    update public.profiles set full_name = v_user.full_name where id = v_user.id;
  end loop;

  insert into public.platform_admins (user_id) values (v_admin);

  -- 2. Platform settings ------------------------------------------------------
  update public.platform_settings set alert_email = 'ops@example.com', support_email = 'support@example.com';
  update public.service_areas set accepting_requests = true where slug = 'portland';
  -- The local web app authenticates its job runner with this development-only
  -- secret (JOB_SECRET in .env.example). Production uses its own secret.
  insert into private.app_secrets (name, secret_hash)
  values ('job_runner', private.sha256_hex('local-dev-job-secret-not-for-production'))
  on conflict (name) do update set secret_hash = excluded.secret_hash;

  -- 3. Venues, created and approved through the real commands -------------------
  for v_venue in
    select * from (values
      (v_cedar, 'Cedar & Salt Kitchen', 'restaurant', 'Beaverton',
        'Wood-fired Northwest cooking with a private dining room and family-style menus.',
        '{"wheelchair_access":"yes","kids_menu":"yes","outside_cake":"yes","full_bar":"yes","non_alcoholic_options":"yes","parking":"yes","av_equipment":"unknown"}'::jsonb,
        'all_ages'),
      (v_taproom, 'Tualatin Valley Taproom', 'bar_brewery', 'Hillsboro',
        'A neighborhood brewery with a reservable mezzanine and a rotating food menu.',
        '{"wheelchair_access":"no","full_bar":"no","non_alcoholic_options":"yes","parking":"yes","outdoor_space":"yes","outside_cake":"yes"}'::jsonb,
        'minors_until_evening'),
      (v_lanes, 'Rose City Lanes', 'activity', 'Inner Southeast',
        'Twelve bowling lanes, a party room and a kitchen that does pizza, salads and platters.',
        '{"wheelchair_access":"yes","kids_menu":"yes","outside_cake":"yes","full_bar":"yes","non_alcoholic_options":"yes","parking":"yes","av_equipment":"yes"}'::jsonb,
        'all_ages')
    ) as t(owner_id, name, venue_type, place, description, features, age_policy)
  loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_venue.owner_id, 'role', 'authenticated')::text, true);
    v_result := public.create_venue(jsonb_build_object(
      'name', v_venue.name,
      'venue_type', v_venue.venue_type,
      'place_id', (select id from public.area_places where name = v_venue.place),
      'role_at_venue', 'Owner',
      'evidence', 'Seed data for local development.',
      'phone', '503-555-0100'
    ));
    v_location := (v_result ->> 'location_id')::uuid;

    select id into v_claim from public.venue_claims where location_id = v_location;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform public.admin_review_claim(v_claim, true, 'Seed venue');

    update public.locations
    set opted_in = true, min_notice_hours = 48, description = v_venue.description, features = v_venue.features,
        age_policy = v_venue.age_policy,
        default_cancellation_terms = 'Free cancellation up to 72 hours before the event. After that the deposit is kept.'
    where id = v_location;

    if v_venue.venue_type = 'restaurant' then
      insert into public.spaces (location_id, name, kind, seated_capacity, standing_capacity, offers_meal, fb_minimum_cents, position, description)
      values
        (v_location, 'Main dining room', 'shared_dining', 40, null, true, 0, 0, 'Tables can be joined for groups of up to 20.'),
        (v_location, 'Cedar Room', 'private_room', 24, 35, true, 120000, 1, 'Private room with a door, one long table or three rounds.');
    elsif v_venue.venue_type = 'bar_brewery' then
      insert into public.spaces (location_id, name, kind, seated_capacity, standing_capacity, offers_meal, fb_minimum_cents, position, description)
      values
        (v_location, 'Mezzanine', 'semi_private', 30, 50, true, 80000, 0, 'Overlooks the brewhouse. Reserved for your group, open to the room below.'),
        (v_location, 'Patio', 'shared_dining', 40, 60, true, null, 1, 'Covered and heated. Minimum varies by season.');
    else
      insert into public.spaces (location_id, name, kind, seated_capacity, standing_capacity, active_capacity, offers_meal, offers_activity, fb_minimum_cents, position, description)
      values
        (v_location, 'Lanes 1-6', 'activity_area', null, null, 36, false, true, 0, 0, 'Six lanes side by side, shoes included.'),
        (v_location, 'Party room + lanes', 'private_room', 30, 40, 30, true, true, 60000, 1, 'Private room next to four reserved lanes.');
    end if;

    insert into public.service_windows (location_id, weekday, start_time, end_time, label)
    select v_location, d, '11:00', '22:00', 'Open' from generate_series(0, 6) as d;
  end loop;

  -- 4. One open request so venue inboxes are not empty ---------------------------
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_organizer, 'role', 'authenticated')::text, true);
  perform public.publish_request(jsonb_build_object(
    'kind', 'meal',
    'occasion', 'Graduation dinner',
    'place_id', (select id from public.area_places where name = 'Beaverton'),
    'radius_km', 25,
    'headcount_min', 18,
    'headcount_max', 20,
    'includes_minors', true,
    'duration_minutes', 150,
    'dates_flexible', false,
    'budget_type', 'per_person',
    'budget_cents', 6000,
    'budget_strict', false,
    'payer', 'organizer',
    'seating', 'one_table',
    'privacy', 'shared_ok',
    'privacy_required', false,
    'service_style', 'family_style',
    'separate_checks', false,
    'requirements', jsonb_build_array(jsonb_build_object('key', 'outside_cake', 'level', 'must')),
    'dietary_notes', 'Two vegetarians and one guest with a tree-nut allergy.',
    'notes', 'Celebrating a high-school graduation. Grandparents are coming, so not too loud please.',
    'date_options', jsonb_build_array(
      jsonb_build_object('local_date', v_date, 'start_time', '18:00'),
      jsonb_build_object('local_date', v_date + 1, 'start_time', '17:30')
    )
  ), 'seed-request-1');

  perform set_config('request.jwt.claims', '', true);
  -- Run matching once so the invitations exist straight away.
  perform private.tick();
end
$seed$;
