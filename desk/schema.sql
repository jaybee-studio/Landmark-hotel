begin;
create schema hotel;
revoke all on schema hotel from public,anon,authenticated;
create table hotel.staff(uid uuid primary key, role text not null check(role in ('manager','hotel','resort','cleaner')));
create table hotel.rooms(
 id serial primary key, site text not null check(site in ('hotel','resort')),
 label text not null check(length(trim(label)) between 1 and 36), rate bigint not null check(rate between 1 and 1000000000),
 dirty boolean not null default true, enabled boolean not null default true, unique(site,label));
create table hotel.stays(
 id uuid primary key, room int not null references hotel.rooms, guest text not null check(length(trim(guest)) between 1 and 90),
 phone text not null check(phone ~ '^[+]?[0-9]{6,15}$'), arrival date not null, departure date not null,
 rate bigint not null check(rate>0), state text not null default 'booked' check(state in ('booked','in','out','cancelled')),
 version int not null default 1, check(departure-arrival between 1 and 366),
 exclude using gist (int4range(room,room,'[]') with &&, daterange(arrival,departure,'[)') with &&) where(state in ('booked','in')));
create unique index single_occupancy on hotel.stays(room) where state='in';
create table hotel.payments(id uuid primary key, stay uuid not null references hotel.stays, amount bigint not null check(amount<>0),
 method text not null check(method in ('cash','card','bank')), at timestamptz not null default now(), actor uuid not null);
create table hotel.requests(
 id uuid primary key, site text not null check(site in ('hotel','resort')), guest text not null check(length(trim(guest)) between 1 and 90),
 phone text not null check(phone ~ '^[+]?[0-9]{6,15}$'),arrival date not null, departure date not null,check(departure-arrival between 1 and 366),
 at timestamptz not null default now());
alter table hotel.requests enable row level security;
create table hotel.events(id uuid primary key, actor uuid not null, action text not null, item text, at timestamptz not null default now());
alter table hotel.staff enable row level security;
alter table hotel.rooms enable row level security;
alter table hotel.stays enable row level security;
alter table hotel.payments enable row level security;
alter table hotel.events enable row level security;
revoke all on all tables in schema hotel from public,anon,authenticated;
create function hotel.run(a text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); who text; r hotel.rooms; b hotel.stays; d date:=(now() at time zone 'Asia/Ulaanbaatar')::date;
 k uuid; paid bigint; due bigint; n bigint; obj text; firstday date; lastday date;
begin
 select role into who from hotel.staff where uid=u for share;
 if who is null then raise exception 'NO_ACCESS'; end if;
 if a='read' then
 return jsonb_build_object('role',who,'day',d,
 'requests',coalesce((select jsonb_agg(to_jsonb(x) order by at) from hotel.requests x where who='manager' or site=who),'[]'),
 'rooms',coalesce((select jsonb_agg(to_jsonb(x) order by site,label) from hotel.rooms x where who in ('manager','cleaner') or site=who),'[]'),
 'stays',coalesce((select jsonb_agg(case when who='cleaner' then jsonb_build_object('room',room,'state',state) else to_jsonb(x) end order by arrival)
 from hotel.stays x join hotel.rooms y on y.id=x.room where (who='manager' or y.site=who or (who='cleaner' and state='in')) and (state in ('in','booked') or departure>=d-31)),'[]'),
 'payments',coalesce((select jsonb_agg(to_jsonb(t) order by at desc) from hotel.payments t join hotel.stays s on s.id=t.stay join hotel.rooms y on y.id=s.room where (who='manager' or y.site=who) and (s.state in ('in','booked') or s.departure>=d-31 or t.at>=now()-interval '31 days')),'[]'),
 'events',case when who='manager' then coalesce((select jsonb_agg(z) from (select * from hotel.events order by at desc limit 80) z),'[]') else '[]'::jsonb end);
 end if;
 k:=(p->>'request')::uuid;
 if k is null then raise exception 'INVALID'; end if;
 if exists(select from hotel.events where id=k and actor=u and action=a) then return '{"ok":true}';end if;
 if a='add' and who<>'manager' then raise exception 'NO_ACCESS';end if;
 if a='decline' then
 delete from hotel.requests where id=(p->>'source')::uuid and (site=who or who='manager') returning id into obj;
 if obj is null then raise exception 'STALE';end if;
 elsif a='add' and who='manager' then
 insert into hotel.rooms(site,label,rate) values(p->>'site',upper(trim(p->>'label')),(p->>'rate')::bigint) returning id into obj;
 else
 if a not in ('ready','dirty','edit','book') then
 select * into b from hotel.stays where id=(p->>'id')::uuid for update;
 if b.id is null or b.version is distinct from (p->>'version')::int or b.state not in ('booked','in') then raise exception 'STALE';end if;
 end if;
 select * into r from hotel.rooms where id=coalesce(b.room,(p->>'room')::int) for update;
 if r.id is null or (who not in ('manager','cleaner') and who<>r.site) or (who='cleaner' and a not in ('ready','dirty')) then raise exception 'NO_ACCESS';end if;
 obj:=coalesce(b.id::text,r.id::text);
 if a in ('ready','dirty') then
 if exists(select from hotel.stays where room=r.id and state='in') then raise exception 'OCCUPIED';end if;
 update hotel.rooms set dirty=(a='dirty') where id=r.id;
 elsif a='edit' and who='manager' then
 if not (p->>'enabled')::boolean and exists(select from hotel.stays where room=r.id and state in ('in','booked')) then raise exception 'OCCUPIED';end if;
 update hotel.rooms set rate=(p->>'rate')::bigint,enabled=(p->>'enabled')::boolean where id=r.id;
 elsif a='book' then
 if not r.enabled or r.rate is distinct from (p->>'rate')::bigint then raise exception 'STALE';end if;
 firstday:=(p->>'arrival')::date;lastday:=(p->>'departure')::date;
 if firstday<d or firstday>d+1095 or (firstday=d and exists(select from hotel.stays where room=r.id and state='in' and departure<d)) then raise exception 'DATES';end if;
 if p ? 'source' then
 delete from hotel.requests where id=(p->>'source')::uuid and site=r.site and arrival=firstday and departure=lastday and guest=trim(p->>'guest') and phone=trim(p->>'phone');
 if not found then raise exception 'STALE';end if;
 end if;
 insert into hotel.stays(id,room,guest,phone,arrival,departure,rate) values(k,r.id,trim(p->>'guest'),trim(p->>'phone'),firstday,lastday,r.rate);
 obj:=k::text;
 elsif b.id is not null then
 select coalesce(sum(amount),0) into paid from hotel.payments where stay=b.id;
 due:=(b.departure-b.arrival)*b.rate;
 if a='checkin' and b.state='booked' then
 if r.dirty then raise exception 'DIRTY';end if;
 if d<b.arrival or d>=b.departure then raise exception 'DATES';end if;
 update hotel.stays set state='in' where id=b.id;
 elsif a='checkout' and b.state='in' then
 if paid<>due then raise exception 'BALANCE';end if;
 update hotel.stays set state='out' where id=b.id;
 update hotel.rooms set dirty=true where id=r.id;
 elsif a='cancel' and b.state='booked' then
 if paid<>0 then raise exception 'REFUND';end if;
 update hotel.stays set state='cancelled' where id=b.id;
 elsif a='change' then
 firstday:=(p->>'arrival')::date;lastday:=(p->>'departure')::date;
 if (b.state='in' and (firstday<>b.arrival or lastday<d)) or (b.state='booked' and firstday<d) or firstday>d+1095 or (lastday-firstday)*b.rate<paid then raise exception 'DATES';end if;
 update hotel.stays set arrival=firstday,departure=lastday where id=b.id;
 elsif a in ('pay','refund') then
 n:=(p->>'amount')::bigint;
 if n<=0 or (a='refund' and (who<>'manager' or n>paid)) or (a='pay' and n>due-paid) then raise exception 'BALANCE';end if;
 insert into hotel.payments values(k,b.id,case when a='pay' then n else -n end,p->>'method',now(),u);
 else raise exception 'NO_ACCESS';end if;
 update hotel.stays set version=version+1 where id=b.id;
 else raise exception 'NO_ACCESS';end if;
 end if;
 insert into hotel.events(id,actor,action,item) values(k,u,a,obj);
 return '{"ok":true}';
end $$;
revoke all on function hotel.run(text,jsonb) from public,anon;
grant usage on schema hotel to authenticated;
grant execute on function hotel.run(text,jsonb) to authenticated;
create function public.nomadia(a text,p jsonb) returns jsonb language sql security invoker set search_path='' as 'select hotel.run(a,p)';
revoke all on function public.nomadia(text,jsonb) from public,anon;
grant execute on function public.nomadia(text,jsonb) to authenticated;
commit;
