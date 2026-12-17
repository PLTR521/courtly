create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create type public.program_kind as enum ('open_play', 'lesson');
create type public.booking_state as enum ('held', 'confirmed', 'expired', 'cancelled');
create type public.payment_state as enum ('pending', 'confirming', 'paid', 'failed', 'refunding', 'partially_refunded', 'refunded');

create table public.facilities (
  id uuid primary key default gen_random_uuid(), name text not null,
  timezone text not null default 'Asia/Seoul',
  opens time not null default '07:00', closes time not null default '22:00',
  full_refund_hours integer not null default 24 check (full_refund_hours >= 0),
  partial_refund_hours integer not null default 3 check (partial_refund_hours >= 0),
  partial_refund_percent integer not null default 50 check (partial_refund_percent between 0 and 100),
  check (closes > opens and full_refund_hours >= partial_refund_hours)
);

create table public.courts (
  id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities,
  name text not null, hourly_price integer not null check (hourly_price between 100 and 1000000),
  active boolean not null default true, unique (facility_id, name)
);

create table public.closures (
  id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities,
  court_id uuid references public.courts, starts_at timestamptz not null, ends_at timestamptz not null,
  reason text not null, check (ends_at > starts_at)
);

create table public.programs (
  id uuid primary key default gen_random_uuid(), court_id uuid not null references public.courts,
  kind public.program_kind not null, title text not null, description text not null default '',
  host text not null, starts_at timestamptz not null, ends_at timestamptz not null,
  capacity integer not null check (capacity between 1 and 40), fee integer not null check (fee between 100 and 1000000),
  published boolean not null default true, check (ends_at > starts_at),
  exclude using gist (court_id with =, tstzrange(starts_at, ends_at, '[)') with &&) where (published)
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60)
);
create table public.facility_admins (
  facility_id uuid references public.facilities on delete cascade,
  user_id uuid references auth.users on delete cascade, primary key (facility_id, user_id)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities,
  user_id uuid references auth.users on delete set null, court_id uuid not null references public.courts,
  program_id uuid references public.programs, starts_at timestamptz not null, ends_at timestamptz not null,
  label text not null, total integer not null check (total > 0),
  state public.booking_state not null default 'held', expires_at timestamptz not null,
  created_at timestamptz not null default now(), check (ends_at > starts_at),
  exclude using gist (court_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (program_id is null and state in ('held', 'confirmed'))
);
create index bookings_member on public.bookings(user_id, created_at desc);
create index bookings_program on public.bookings(program_id) where program_id is not null;
create unique index booking_active_participant on public.bookings(program_id, user_id)
  where program_id is not null and state in ('held', 'confirmed');

create table public.payments (
  booking_id uuid primary key references public.bookings,
  payment_key text unique, transaction_id text unique,
  state public.payment_state not null default 'pending',
  refund_due integer check (refund_due >= 0), refunded integer not null default 0 check (refunded >= 0),
  refund_transaction_id text unique, provider_code text,
  updated_at timestamptz not null default now()
);

alter table public.facilities enable row level security;
alter table public.courts enable row level security;
alter table public.closures enable row level security;
alter table public.programs enable row level security;
alter table public.profiles enable row level security;
alter table public.facility_admins enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;

revoke all on public.facilities, public.courts, public.closures, public.programs, public.profiles,
  public.facility_admins, public.bookings, public.payments from public, anon, authenticated;
grant select on public.facilities, public.courts, public.programs to anon, authenticated;
grant select on public.facility_admins, public.bookings, public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select (booking_id, state, refunded, refund_due, updated_at) on public.payments to authenticated;
grant all on public.facilities, public.courts, public.closures, public.programs, public.profiles,
  public.facility_admins, public.bookings, public.payments to service_role;

create policy public_facilities on public.facilities for select using (true);
create policy public_courts on public.courts for select using (active);
create policy public_programs on public.programs for select using (published);
create policy member_profile_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy member_profile_write on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy member_admin_scope on public.facility_admins for select to authenticated using (user_id = (select auth.uid()));
create policy member_booking_read on public.bookings for select to authenticated using (
  user_id = (select auth.uid()) or exists (select 1 from public.facility_admins a where a.facility_id = bookings.facility_id and a.user_id = (select auth.uid()))
);
create policy member_payment_read on public.payments for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id)
);

create function public.create_member_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', ''), 60));
  return new;
end;
$$;
revoke all on function public.create_member_profile() from public, anon, authenticated;
create trigger new_member_profile after insert on auth.users for each row execute function public.create_member_profile();

create schema courtly_internal;
revoke all on schema courtly_internal from public, anon, authenticated;
grant usage on schema courtly_internal to service_role;
create function courtly_internal.lock_member(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id=p_user for key share;
  return found;
end;
$$;
revoke all on function courtly_internal.lock_member(uuid) from public, anon, authenticated;
grant execute on function courtly_internal.lock_member(uuid) to service_role;

create function public.expire_holds(p_court uuid) returns void
language sql set search_path = '' as $$
  with expired as (
    update public.bookings b set state = 'expired'
      from public.payments p
      where b.id = p.booking_id and b.court_id = p_court and b.state = 'held'
        and b.expires_at <= clock_timestamp() and p.state = 'pending'
      returning b.id
  )
  update public.payments p set state = 'failed', provider_code = 'HOLD_EXPIRED', updated_at = clock_timestamp()
    from expired where p.booking_id = expired.id;
$$;

create function public.court_is_open(p_court uuid, p_start timestamptz, p_end timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.courts c join public.facilities f on f.id = c.facility_id
    where c.id = p_court and c.active
      and (p_start at time zone f.timezone)::date = (p_end at time zone f.timezone)::date
      and (p_start at time zone f.timezone)::time >= f.opens
      and (p_end at time zone f.timezone)::time <= f.closes
      and not exists (select 1 from public.closures x where x.facility_id = c.facility_id
        and (x.court_id is null or x.court_id = p_court) and x.starts_at < p_end and x.ends_at > p_start)
  );
$$;

create function public.reserve(p_user uuid, p_court uuid, p_start timestamptz, p_program uuid default null)
returns public.bookings language plpgsql set search_path = '' as $$
declare c public.courts; f public.facilities; e public.programs; b public.bookings;
  slot_start timestamptz; slot_end timestamptz; label text; price integer;
begin
  if p_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if not courtly_internal.lock_member(p_user) then raise exception 'AUTH_REQUIRED'; end if;
  if p_program is not null then
    select * into e from public.programs where id = p_program;
    if not found then raise exception 'PROGRAM_UNAVAILABLE'; end if;
    p_court := e.court_id;
  end if;
  select facilities.* into f from public.facilities join public.courts on courts.facility_id = facilities.id
    where courts.id = p_court for share of facilities;
  select * into c from public.courts where id = p_court and active for update;
  if not found then raise exception 'COURT_UNAVAILABLE'; end if;
  perform public.expire_holds(c.id);
  if p_program is not null then
    select * into e from public.programs where id = p_program and court_id = c.id and published for update;
    if not found or e.starts_at <= clock_timestamp() then raise exception 'PROGRAM_UNAVAILABLE'; end if;
    select * into b from public.bookings where program_id = e.id and user_id = p_user and state in ('held', 'confirmed');
    if found then return b; end if;
    if (select count(*) from public.bookings where program_id = e.id and state in ('held', 'confirmed')) >= e.capacity then
      raise exception 'PROGRAM_FULL';
    end if;
    slot_start := e.starts_at; slot_end := e.ends_at; label := e.title; price := e.fee;
  else
    if p_start is null or date_trunc('hour', p_start at time zone f.timezone) <> p_start at time zone f.timezone then raise exception 'INVALID_SLOT'; end if;
    slot_start := p_start; slot_end := p_start + interval '1 hour'; label := c.name; price := c.hourly_price;
    select * into b from public.bookings where program_id is null and court_id = c.id and user_id = p_user
      and starts_at = slot_start and state in ('held', 'confirmed');
    if found then return b; end if;
    if exists (select 1 from public.programs where court_id = c.id and published
      and starts_at < slot_end and ends_at > slot_start) then raise exception 'SLOT_UNAVAILABLE'; end if;
  end if;
  if slot_start <= clock_timestamp() or slot_start > clock_timestamp() + interval '31 days'
    or not public.court_is_open(c.id, slot_start, slot_end) then raise exception 'SLOT_UNAVAILABLE'; end if;
  insert into public.bookings (facility_id, user_id, court_id, program_id, starts_at, ends_at, label, total, expires_at)
    values (c.facility_id, p_user, c.id, p_program, slot_start, slot_end, label, price, clock_timestamp() + interval '10 minutes')
    returning * into b;
  insert into public.payments (booking_id) values (b.id);
  return b;
exception when exclusion_violation then raise exception 'SLOT_UNAVAILABLE';
end;
$$;

create function public.availability(p_day date) returns table (
  court_id uuid, court_name text, starts_at timestamptz, price integer, available boolean
) language sql stable set search_path = '' as $$
  select c.id, c.name, s.starts_at, c.hourly_price,
    s.starts_at > now() and s.starts_at <= now() + interval '31 days'
    and public.court_is_open(c.id, s.starts_at, s.starts_at + interval '1 hour')
    and not exists (select 1 from public.programs e where e.court_id = c.id and e.published
      and e.starts_at < s.starts_at + interval '1 hour' and e.ends_at > s.starts_at)
    and not exists (select 1 from public.bookings b join public.payments p on p.booking_id = b.id
      where b.court_id = c.id and b.program_id is null and b.starts_at < s.starts_at + interval '1 hour' and b.ends_at > s.starts_at
      and (b.state = 'confirmed' or (b.state = 'held' and (b.expires_at > now() or p.state = 'confirming'))))
  from public.courts c join public.facilities f on f.id = c.facility_id
  cross join lateral generate_series((p_day + f.opens) at time zone f.timezone,
    ((p_day + f.closes) at time zone f.timezone) - interval '1 hour', interval '1 hour') as s(starts_at)
  where c.active order by s.starts_at, c.name;
$$;

create function public.program_catalog() returns table (
  id uuid, kind public.program_kind, title text, description text, host text, court_name text,
  starts_at timestamptz, ends_at timestamptz, capacity integer, remaining integer, fee integer
) language sql stable set search_path = '' as $$
  select e.id, e.kind, e.title, e.description, e.host, c.name, e.starts_at, e.ends_at, e.capacity,
    e.capacity - (select count(*)::integer from public.bookings b join public.payments p on p.booking_id = b.id
      where b.program_id = e.id and (b.state = 'confirmed' or (b.state = 'held' and (b.expires_at > now() or p.state = 'confirming')))), e.fee
  from public.programs e join public.courts c on c.id = e.court_id
  where e.published and e.starts_at > now() and c.active and public.court_is_open(e.court_id, e.starts_at, e.ends_at)
  order by e.starts_at;
$$;

create function public.payment_begin(p_user uuid, p_order uuid, p_key text, p_amount integer)
returns public.payment_state language plpgsql set search_path = '' as $$
declare b public.bookings; p public.payments;
begin
  select * into b from public.bookings where id = p_order and user_id = p_user for update;
  if not found or b.total <> p_amount or p_key is null or char_length(p_key) not between 1 and 200 then
    raise exception 'INVALID_ORDER';
  end if;
  select * into p from public.payments where booking_id = b.id for update;
  if p.payment_key is not null and p.payment_key <> p_key then raise exception 'PAYMENT_KEY_MISMATCH'; end if;
  if p.state in ('paid','refunding','partially_refunded','refunded','confirming') then return p.state; end if;
  if b.state <> 'held' or p.state <> 'pending' or b.expires_at <= clock_timestamp() then raise exception 'HOLD_EXPIRED'; end if;
  update public.payments set state='confirming', payment_key=p_key, updated_at=clock_timestamp() where booking_id=b.id;
  return 'confirming'::public.payment_state;
end;
$$;

create function public.payment_finish(p_order uuid, p_key text, p_transaction text, p_success boolean, p_code text default null)
returns public.payment_state language plpgsql set search_path = '' as $$
declare b public.bookings; p public.payments;
begin
  select * into b from public.bookings where id=p_order for update;
  select * into p from public.payments where booking_id=p_order for update;
  if not found or p.payment_key is distinct from p_key then raise exception 'INVALID_ORDER'; end if;
  if p.state <> 'confirming' then return p.state; end if;
  if p_success and (p_transaction is null or p_transaction = '') then raise exception 'MISSING_TRANSACTION'; end if;
  update public.bookings set state=case when p_success then 'confirmed'::public.booking_state else 'expired'::public.booking_state end where id=b.id;
  update public.payments set state=case when p_success then 'paid'::public.payment_state else 'failed'::public.payment_state end,
    transaction_id=p_transaction, provider_code=p_code, updated_at=clock_timestamp() where booking_id=b.id returning * into p;
  return p.state;
end;
$$;

create function public.release_pending(p_user uuid, p_order uuid) returns boolean
language plpgsql set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id=p_order and user_id=p_user for update;
  if not found or b.state <> 'held' then return false; end if;
  update public.payments set state='failed', provider_code='CHECKOUT_ABORTED', updated_at=clock_timestamp()
    where booking_id=b.id and state='pending';
  if not found then return false; end if;
  update public.bookings set state='cancelled' where id=b.id;
  return true;
end;
$$;

create function public.refund_begin(p_user uuid, p_order uuid, p_admin boolean default false)
returns public.payments language plpgsql set search_path = '' as $$
declare b public.bookings; p public.payments; f public.facilities; rate integer;
begin
  select * into b from public.bookings where id=p_order for update;
  if not found then raise exception 'INVALID_ORDER'; end if;
  if p_admin then
    if not exists(select 1 from public.facility_admins where user_id=p_user and facility_id=b.facility_id) then
      raise exception 'FORBIDDEN';
    end if;
  elsif b.user_id is distinct from p_user then raise exception 'INVALID_ORDER'; end if;
  select * into p from public.payments where booking_id=b.id for update;
  if b.state='cancelled' and p.refund_due is not null then return p; end if;
  if p.state='refunding' then return p; end if;
  if p.state <> 'paid' or b.state <> 'confirmed' or (not p_admin and b.starts_at <= clock_timestamp()) then
    raise exception 'CANCELLATION_UNAVAILABLE';
  end if;
  select * into f from public.facilities where id=b.facility_id;
  rate := case when p_admin or b.starts_at >= clock_timestamp() + make_interval(hours=>f.full_refund_hours) then 100
    when b.starts_at >= clock_timestamp() + make_interval(hours=>f.partial_refund_hours) then f.partial_refund_percent else 0 end;
  update public.payments set refund_due=floor(b.total::numeric * rate / 100),
    state=case when rate=0 then 'paid'::public.payment_state else 'refunding'::public.payment_state end,
    updated_at=clock_timestamp() where booking_id=b.id returning * into p;
  if p.refund_due = 0 then
    update public.bookings set state='cancelled' where id=b.id;
  end if;
  return p;
end;
$$;

create function public.refund_finish(p_order uuid, p_transaction text, p_refunded integer)
returns public.payment_state language plpgsql set search_path = '' as $$
declare b public.bookings; p public.payments;
begin
  select * into b from public.bookings where id=p_order for update;
  select * into p from public.payments where booking_id=p_order for update;
  if not found then raise exception 'INVALID_ORDER'; end if;
  if p.state <> 'refunding' then return p.state; end if;
  if p_refunded is distinct from p.refund_due or p_refunded <= 0 or p_refunded > b.total
    or p_transaction is null or p_transaction = '' then raise exception 'REFUND_MISMATCH'; end if;
  update public.bookings set state='cancelled' where id=b.id;
  update public.payments set state=case when p_refunded=b.total then 'refunded'::public.payment_state else 'partially_refunded'::public.payment_state end,
    refunded=p_refunded, refund_transaction_id=p_transaction, updated_at=clock_timestamp()
    where booking_id=b.id returning * into p;
  return p.state;
end;
$$;

revoke execute on function public.expire_holds(uuid), public.court_is_open(uuid,timestamptz,timestamptz),
  public.reserve(uuid,uuid,timestamptz,uuid), public.availability(date), public.program_catalog(),
  public.payment_begin(uuid,uuid,text,integer), public.payment_finish(uuid,text,text,boolean,text),
  public.release_pending(uuid,uuid), public.refund_begin(uuid,uuid,boolean), public.refund_finish(uuid,text,integer)
  from public, anon, authenticated;
grant execute on function public.expire_holds(uuid), public.court_is_open(uuid,timestamptz,timestamptz),
  public.reserve(uuid,uuid,timestamptz,uuid), public.availability(date), public.program_catalog(),
  public.payment_begin(uuid,uuid,text,integer), public.payment_finish(uuid,text,text,boolean,text),
  public.release_pending(uuid,uuid), public.refund_begin(uuid,uuid,boolean), public.refund_finish(uuid,text,integer)
  to service_role;
