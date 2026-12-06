create schema pvf;
revoke all on schema pvf from public,anon,authenticated;
grant usage on schema pvf to service_role;

create table pvf.accounts (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null check(handle ~ '^[a-z][a-z0-9_-]{2,31}$'),
  recovery_hash text not null, admin boolean not null default false
);
create table pvf.limits (bucket text primary key, hits integer not null, until_at timestamptz not null);
create table pvf.venues (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references pvf.accounts on delete cascade,
  external_id text not null, profile jsonb not null, state text not null default 'draft'
    check(state in('draft','review','approved','declined')), updated_at timestamptz not null default now(),
  unique(owner_id,external_id)
);
create table pvf.briefs (
  id uuid primary key, owner_id uuid not null references pvf.accounts on delete cascade,
  details jsonb not null, state text not null default 'draft' check(state in('draft','open','selected','booked','closed')),
  deadline timestamptz, selected_id uuid, booking_ref text, updated_at timestamptz not null default now()
);
create table pvf.proposals (
  id uuid primary key default gen_random_uuid(), brief_id uuid not null references pvf.briefs on delete cascade,
  venue_id uuid not null references pvf.venues on delete cascade, venue_name text not null, quote jsonb not null,
  created_at timestamptz not null default now(), unique(brief_id,venue_id)
);
create table pvf.messages (
  id uuid primary key default gen_random_uuid(), offer_id uuid not null references pvf.proposals on delete cascade,
  author_id uuid not null references pvf.accounts on delete cascade, body text not null check(length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);
create table pvf.import_keys (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references pvf.accounts on delete cascade,
  digest text unique not null, expires_at timestamptz not null default (now()+ interval '30 days')
);
create index on pvf.briefs(owner_id,updated_at desc);
create index on pvf.briefs(state,deadline);
create index on pvf.venues(owner_id,state);
create index on pvf.proposals(venue_id);
create index on pvf.messages(offer_id,created_at);
grant select,insert,update,delete on all tables in schema pvf to service_role;
alter default privileges in schema pvf revoke all on tables from public,anon,authenticated;

create function pvf.matches(v pvf.venues,b pvf.briefs) returns boolean language sql stable set search_path='' as $$
 select v.state='approved' and b.state='open' and b.deadline>now() and v.owner_id<>b.owner_id
 and lower(trim(split_part(v.profile->>'city',',',1)))=lower(trim(split_part(b.details->>'city',',',1)))
 and (v.profile->>'capacity')::integer >= (b.details->>'guests')::integer
 and (jsonb_array_length(v.profile->'events')=0 or v.profile->'events' ? (b.details->>'event'))
$$;
-- Exposed only to the first-party server. It authenticates the actor independently.
create function public.pvf_gate(action text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a pvf.accounts; n int; v_id uuid;
begin
 case action
 when 'limit' then
   delete from pvf.limits where until_at < now();
   insert into pvf.limits values(payload->>'key',1,now()+make_interval(secs=>(payload->>'seconds')::int))
   on conflict(bucket) do update set hits=pvf.limits.hits+1 returning hits into n;
   return to_jsonb(n <= (payload->>'max')::int);
 when 'register' then
   insert into pvf.accounts(id,handle,recovery_hash) values((payload->>'id')::uuid,payload->>'handle',payload->>'digest');
   return 'true';
 when 'lookup' then
   select * into a from pvf.accounts where handle=payload->>'handle';
   return to_jsonb(a.id);
 when 'recover' then
   update pvf.accounts set recovery_hash=payload->>'next' where handle=payload->>'handle' and recovery_hash=payload->>'digest' returning id into v_id;
   return to_jsonb(v_id);
 when 'key-owner' then
   select owner_id into v_id from pvf.import_keys where digest=payload->>'digest' and expires_at>now();
   return to_jsonb(v_id);
 else raise exception 'Unsupported operation';
 end case;
end $$;
revoke all on function public.pvf_gate(text,jsonb) from public,anon,authenticated;
grant execute on function public.pvf_gate(text,jsonb) to service_role;

create function public.pvf_workspace(actor uuid, action text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a pvf.accounts; b pvf.briefs; v pvf.venues; p pvf.proposals; item jsonb; result jsonb='[]'; vid uuid; bid uuid; pid uuid;
begin
 select * into strict a from pvf.accounts where id=actor;
 if action='home' then
   return jsonb_build_object('handle',a.handle,'admin',a.admin,
   'briefs',coalesce((select jsonb_agg(to_jsonb(x)-'owner_id' order by x.updated_at desc) from pvf.briefs x where x.owner_id=actor),'[]'::jsonb),
   'venues',coalesce((select jsonb_agg(to_jsonb(x)-'owner_id' order by x.updated_at desc) from pvf.venues x where x.owner_id=actor),'[]'::jsonb),
   'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'brief_id',o.brief_id,'venue_id',o.venue_id,'venue_name',o.venue_name,'quote',o.quote,'event',r.details->>'event','state',case when r.selected_id=o.id then r.state when r.state in('booked','closed') then 'closed' else 'submitted' end,'booking_ref',case when r.selected_id=o.id then r.booking_ref end) order by o.created_at desc)
     from pvf.proposals o join pvf.briefs r on r.id=o.brief_id join pvf.venues h on h.id=o.venue_id where r.owner_id=actor or h.owner_id=actor),'[]'::jsonb),
   'leads',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'details',r.details,'deadline',r.deadline,'venue_id',h.id,'venue_name',h.profile->>'name') order by r.deadline)
     from pvf.venues h join pvf.briefs r on pvf.matches(h,r) where h.owner_id=actor and not exists(select 1 from pvf.proposals o where o.brief_id=r.id and o.venue_id=h.id)),'[]'::jsonb),
   'keys',coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'expires_at',k.expires_at)) from pvf.import_keys k where owner_id=actor and expires_at>now()),'[]'::jsonb),
   'review',case when a.admin then coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'profile',h.profile,'handle',s.handle)) from pvf.venues h join pvf.accounts s on s.id=h.owner_id where h.state='review'),'[]'::jsonb) else '[]'::jsonb end);
 elsif action='brief-save' then
   bid=(payload->>'id')::uuid;
   insert into pvf.briefs(id,owner_id,details) values(bid,actor,payload->'details')
   on conflict(id) do update set details=excluded.details,updated_at=now() where pvf.briefs.owner_id=actor and pvf.briefs.state='draft'
   returning id into bid;
   if bid is null then raise exception 'Only your drafts can be edited'; end if;
   return to_jsonb(bid);
 elsif action in('publish','close') then
   select * into b from pvf.briefs where id=(payload->>'id')::uuid and owner_id=actor for update;
   if b.id is null then raise exception 'Brief unavailable'; end if;
   if action='publish' and b.state in('draft','open') then
     update pvf.briefs set state='open',deadline=coalesce(deadline,now()+interval '14 days'),updated_at=now() where id=b.id;
   elsif action='close' and b.state in('draft','open','selected','closed') then
     update pvf.briefs set state='closed',updated_at=now() where id=b.id;
   else raise exception 'This brief has changed. Refresh to continue'; end if;
 elsif action in('venue-save','import') then
   for item in select value from jsonb_array_elements(payload->'venues') loop
     insert into pvf.venues(owner_id,external_id,profile) values(actor,item->>'external_id',item)
     on conflict(owner_id,external_id) do update set profile=excluded.profile,updated_at=now(),state='draft'
       where pvf.venues.state in ('draft','declined') or (action='venue-save' and pvf.venues.profile<>excluded.profile)
     returning id into vid;
     if vid is null then
       select * into v from pvf.venues where owner_id=actor and external_id=item->>'external_id';
       if v.profile<>item then raise exception 'A submitted venue must be edited by its operator'; end if;
       vid=v.id;
     end if;
     result=result||jsonb_build_array(jsonb_build_object('id',vid,'external_id',item->>'external_id'));
   end loop;
   return result;
 elsif action='venue-submit' then
   update pvf.venues set state='review',updated_at=now() where id=(payload->>'id')::uuid and owner_id=actor and state in('review','draft','declined');
   if not found then raise exception 'Venue is unavailable for review'; end if;
 elsif action='venue-review' then
   if not a.admin or payload->>'decision' not in ('approved','declined') then raise exception 'Review access required'; end if;
   update pvf.venues set state=payload->>'decision',updated_at=now() where id=(payload->>'id')::uuid and state='review';
   if not found then raise exception 'Review already completed'; end if;
 elsif action='offer' then
   select * into v from pvf.venues where id=(payload->>'venue_id')::uuid and owner_id=actor for share;
   select * into b from pvf.briefs where id=(payload->>'brief_id')::uuid for update;
   if v.id is null or b.id is null or not pvf.matches(v,b) then raise exception 'Request is unavailable'; end if;
   if (payload->'quote'->>'expiry')::timestamptz<=now() then raise exception 'Choose a future expiration'; end if;
   insert into pvf.proposals(brief_id,venue_id,venue_name,quote) values(b.id,v.id,v.profile->>'name',payload->'quote')
     on conflict(brief_id,venue_id) do nothing;
 elsif action in('select','confirm','release','thread','message') then
   select * into p from pvf.proposals where id=(payload->>'id')::uuid;
   select * into b from pvf.briefs where id=p.brief_id for update;
   select * into v from pvf.venues where id=p.venue_id;
   if p.id is null or actor not in (b.owner_id,v.owner_id) then raise exception 'Proposal unavailable'; end if;
   if action='select' and actor=b.owner_id and b.state='open' and b.deadline>now() and (p.quote->>'expiry')::timestamptz>now() and v.state='approved' then
     update pvf.briefs set state='selected',selected_id=p.id,updated_at=now() where id=b.id;
   elsif action='confirm' and actor=v.owner_id and b.state='selected' and b.selected_id=p.id and v.state='approved' then
     update pvf.briefs set state='booked',booking_ref=payload->>'reference',updated_at=now() where id=b.id;
   elsif action='release' and b.state='selected' and b.selected_id=p.id then
     update pvf.briefs set state='open',selected_id=null,updated_at=now() where id=b.id;
   elsif action='thread' then
     return coalesce((select jsonb_agg(jsonb_build_object('mine',author_id=actor,'body',body,'created_at',created_at) order by created_at,id) from pvf.messages where offer_id=p.id),'[]'::jsonb);
   elsif action='message' then
     insert into pvf.messages(offer_id,author_id,body) values(p.id,actor,payload->>'body');
   else raise exception 'This proposal cannot be changed in its current state'; end if;
 elsif action='new-key' then
   perform 1 from pvf.accounts where id=actor for update;
   if (select count(*) from pvf.import_keys where owner_id=actor and expires_at>now())>=5 then raise exception 'Revoke an existing key first'; end if;
   insert into pvf.import_keys(owner_id,digest) values(actor,payload->>'digest');
 elsif action='revoke-key' then
   delete from pvf.import_keys where id=(payload->>'id')::uuid and owner_id=actor;
 else raise exception 'Unknown action'; end if;
 return 'true';
end $$;
revoke all on function public.pvf_workspace(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.pvf_workspace(uuid,text,jsonb) to service_role;

-- Private uploads stay within the operator's folder. Only the application issues signed download URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('venue-photos','venue-photos',false,3145728,array['image/jpeg','image/png','image/webp']);
