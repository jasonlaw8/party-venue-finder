alter table pvf.accounts add column test_group uuid;
create or replace function pvf.matches(v pvf.venues,b pvf.briefs) returns boolean language sql stable set search_path='' as $$
 select v.state='approved' and b.state='open' and b.deadline>now() and v.owner_id<>b.owner_id
 and (select test_group from pvf.accounts where id=v.owner_id) is not distinct from (select test_group from pvf.accounts where id=b.owner_id)
 and lower(trim(split_part(v.profile->>'city',',',1)))=lower(trim(split_part(b.details->>'city',',',1)))
 and (v.profile->>'capacity')::integer >= (b.details->>'guests')::integer
 and (jsonb_array_length(v.profile->'events')=0 or v.profile->'events' ? (b.details->>'event'))
$$;
create or replace function public.pvf_directory(record_id uuid default null, page_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (
   select v.id,v.profile-'external_id' as profile from pvf.venues v join pvf.accounts a on a.id=v.owner_id
   where a.test_group is null and v.state='approved' and (record_id is null or v.id=record_id)
   order by lower(v.profile->>'name'),v.id limit 24 offset greatest(0,page_offset)
 ) s
$$;
