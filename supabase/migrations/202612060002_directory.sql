create function public.pvf_directory(record_id uuid default null, page_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (
   select v.id,v.profile-'external_id' as profile from pvf.venues v
   where v.state='approved' and (record_id is null or v.id=record_id)
   order by lower(v.profile->>'name'),v.id limit 24 offset greatest(0,page_offset)
 ) s
$$;
revoke all on function public.pvf_directory(uuid,integer) from public,anon,authenticated;
grant execute on function public.pvf_directory(uuid,integer) to service_role;
