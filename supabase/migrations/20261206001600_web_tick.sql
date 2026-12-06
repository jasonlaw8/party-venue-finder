-- Email is sent by the web app, not the database. Deadline-driven emails
-- (expiry notices, later matching waves) are queued by the database's own
-- scheduler, so something has to ask the web app to deliver them.
--
-- When the two optional settings below exist, the database calls the web
-- app's /api/jobs/tick endpoint every minute. This works on every hosting
-- plan. Without them this is a no-op and an external scheduler (for example
-- Vercel Cron) must call the endpoint instead.
--
--   select vault.create_secret('https://your-site.example/api/jobs/tick', 'pvf_tick_url');
--   select vault.create_secret('<the CRON_SECRET value>', 'pvf_cron_secret');
--
-- Needs the pg_net and Vault extensions, both available on Supabase.
create or replace function private.call_web_tick()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then
    return 'skipped: pg_net or vault is not installed';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''pvf_tick_url''' into v_url;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''pvf_cron_secret''' into v_secret;
  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then
    return 'skipped: pvf_tick_url and pvf_cron_secret are not set';
  end if;
  if v_url !~ '^https://' then
    return 'skipped: pvf_tick_url must start with https://';
  end if;
  execute 'select net.http_get(url := $1, headers := $2, timeout_milliseconds := 55000)'
    using v_url, jsonb_build_object('Authorization', 'Bearer ' || v_secret);
  return 'called';
exception when others then
  -- Never let a scheduling problem break the database's own job run.
  return 'failed: ' || sqlerrm;
end;
$$;

revoke execute on function private.call_web_tick() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('pvf-web-tick', '* * * * *', 'select private.call_web_tick()');
  else
    raise notice 'pg_cron is not installed: schedule /api/jobs/tick with an external scheduler';
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
exception when others then
  raise notice 'could not schedule the web tick: %', sqlerrm;
end;
$$;
