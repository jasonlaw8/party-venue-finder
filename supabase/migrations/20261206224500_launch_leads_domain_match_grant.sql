-- The claim function runs as service_role and calls this helper.
-- Already applied to production; keep it here so a rebuild matches.
grant usage on schema pvf to service_role;
grant execute on function pvf.email_domain_matches_site(text, text) to service_role;
