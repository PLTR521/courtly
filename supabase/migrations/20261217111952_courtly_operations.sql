create or replace function public.expire_holds(p_court uuid) returns void
language plpgsql set search_path = '' as $$
declare target uuid;
begin
  for target in
    select b.id from public.bookings b join public.payments p on p.booking_id=b.id
    where b.court_id=p_court and b.state='held' and b.expires_at <= clock_timestamp() and p.state='pending'
    order by b.id for update of b
  loop
    update public.payments set state='failed', provider_code='HOLD_EXPIRED', updated_at=clock_timestamp()
      where booking_id=target and state='pending';
    if found then update public.bookings set state='expired' where id=target; end if;
  end loop;
end;
$$;

create function public.can_delete_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.bookings b join public.payments p on p.booking_id=b.id
    where b.user_id=old.id and (
      (b.state='confirmed' and b.ends_at > clock_timestamp())
      or (b.state='held' and p.state='pending' and b.expires_at > clock_timestamp())
      or p.state in ('confirming', 'refunding'))
  ) then raise exception 'ACTIVE_ORDERS'; end if;
  return old;
end;
$$;
revoke all on function public.can_delete_member() from public, anon, authenticated;
create trigger guard_member_deletion before delete on auth.users for each row execute function public.can_delete_member();

create function public.admin_scope(p_user uuid, p_facility uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.facility_admins where facility_id=p_facility and user_id=p_user) then
    raise exception 'FORBIDDEN';
  end if;
end;
$$;

create function public.admin_court_price(p_user uuid, p_facility uuid, p_court uuid, p_price integer) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.admin_scope(p_user, p_facility);
  update public.courts set hourly_price=p_price where id=p_court and facility_id=p_facility;
  if not found then raise exception 'COURT_UNAVAILABLE'; end if;
end;
$$;

create function public.admin_facility_settings(p_user uuid,p_facility uuid,p_open time,p_close time,p_full integer,p_partial integer,p_percent integer)
returns void language plpgsql set search_path = '' as $$
declare z text;
begin
  perform public.admin_scope(p_user,p_facility);
  if p_full not between 0 and 744 or p_partial not between 0 and 744 then raise exception 'INVALID_REFUND_POLICY'; end if;
  if extract(minute from p_open) <> 0 or extract(minute from p_close) <> 0 or
    extract(second from p_open) <> 0 or extract(second from p_close) <> 0 or p_close='24:00'::time then
    raise exception 'HOUR_BOUNDARY_REQUIRED';
  end if;
  select timezone into z from public.facilities where id=p_facility for update;
  if exists (select 1 from public.bookings b join public.payments p on b.id=p.booking_id where b.facility_id=p_facility
    and b.ends_at > now() and (b.state='confirmed' or b.state='held' and (b.expires_at > now() or p.state='confirming'))
    and ((b.starts_at at time zone z)::time < p_open or (b.ends_at at time zone z)::time > p_close))
    or exists (select 1 from public.programs e join public.courts c on c.id=e.court_id
      where c.facility_id=p_facility and e.published and e.ends_at > now()
        and ((e.starts_at at time zone z)::time < p_open or (e.ends_at at time zone z)::time > p_close))
    then raise exception 'ACTIVE_ORDERS'; end if;
  update public.facilities set opens=p_open,closes=p_close,full_refund_hours=p_full,
    partial_refund_hours=p_partial,partial_refund_percent=p_percent where id=p_facility;
end;
$$;

create function public.admin_closure(p_user uuid,p_facility uuid,p_court uuid,p_start timestamptz,p_end timestamptz,p_reason text)
returns void language plpgsql set search_path = '' as $$
begin
  perform public.admin_scope(p_user,p_facility);
  perform 1 from public.facilities where id=p_facility for update;
  if p_start >= p_end or p_end <= now() or char_length(trim(p_reason)) not between 1 and 120 then raise exception 'INVALID_CLOSURE'; end if;
  if p_court is not null and not exists(select 1 from public.courts where id=p_court and facility_id=p_facility) then
    raise exception 'COURT_UNAVAILABLE'; end if;
  if exists (select 1 from public.bookings b join public.payments p on p.booking_id=b.id where b.facility_id=p_facility
    and (p_court is null or b.court_id=p_court) and b.starts_at < p_end and b.ends_at > p_start
    and (b.state='confirmed' or b.state='held' and (b.expires_at > now() or p.state='confirming')))
    or exists (select 1 from public.programs e join public.courts c on c.id=e.court_id where c.facility_id=p_facility
    and (p_court is null or c.id=p_court) and e.published and e.starts_at < p_end and e.ends_at > p_start)
    then raise exception 'ACTIVE_ORDERS'; end if;
  insert into public.closures(facility_id,court_id,starts_at,ends_at,reason) values(p_facility,p_court,p_start,p_end,p_reason);
end;
$$;

create function public.admin_program(p_user uuid,p_facility uuid,p_court uuid,p_kind public.program_kind,p_title text,p_description text,
  p_host text,p_start timestamptz,p_end timestamptz,p_capacity integer,p_fee integer)
returns void language plpgsql set search_path = '' as $$
begin
  perform public.admin_scope(p_user,p_facility);
  perform 1 from public.facilities where id=p_facility for share;
  perform 1 from public.courts where id=p_court and facility_id=p_facility for update;
  if not found then raise exception 'COURT_UNAVAILABLE'; end if;
  if p_start <= now() or p_start >= p_end or not public.court_is_open(p_court,p_start,p_end)
    or char_length(trim(p_title)) not between 1 and 100 or char_length(trim(p_host)) not between 1 and 60
    or char_length(p_description) > 1000 then raise exception 'INVALID_PROGRAM'; end if;
  perform public.expire_holds(p_court);
  if exists (select 1 from public.bookings b where b.court_id=p_court and b.program_id is null
    and b.starts_at < p_end and b.ends_at > p_start and b.state in ('held','confirmed'))
    then raise exception 'ACTIVE_ORDERS'; end if;
  insert into public.programs(court_id,kind,title,description,host,starts_at,ends_at,capacity,fee)
    values(p_court,p_kind,p_title,p_description,p_host,p_start,p_end,p_capacity,p_fee);
end;
$$;

create function public.admin_capacity(p_user uuid,p_facility uuid,p_program uuid,p_capacity integer)
returns void language plpgsql set search_path = '' as $$
declare target uuid;
begin
  perform public.admin_scope(p_user,p_facility);
  select c.id into target from public.courts c join public.programs e on e.court_id=c.id
    where c.facility_id=p_facility and e.id=p_program for update of c;
  if not found then raise exception 'PROGRAM_UNAVAILABLE'; end if;
  perform public.expire_holds(target);
  if (select count(*) from public.bookings where program_id=p_program and state in ('held','confirmed')) > p_capacity then
    raise exception 'ACTIVE_ORDERS';
  end if;
  update public.programs set capacity=p_capacity where id=p_program;
end;
$$;

create function public.admin_members(p_user uuid,p_facility uuid)
returns table (id uuid,display_name text,reservations bigint)
language plpgsql stable set search_path = '' as $$
begin
  perform public.admin_scope(p_user,p_facility);
  return query select p.id,p.display_name,count(*) from public.profiles p join public.bookings b on b.user_id=p.id
    where b.facility_id=p_facility group by p.id,p.display_name order by count(*) desc limit 100;
end;
$$;

revoke execute on function public.admin_scope(uuid,uuid),public.admin_court_price(uuid,uuid,uuid,integer),
  public.admin_facility_settings(uuid,uuid,time,time,integer,integer,integer),public.admin_closure(uuid,uuid,uuid,timestamptz,timestamptz,text),
  public.admin_program(uuid,uuid,uuid,public.program_kind,text,text,text,timestamptz,timestamptz,integer,integer),
  public.admin_capacity(uuid,uuid,uuid,integer),public.admin_members(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.admin_scope(uuid,uuid),public.admin_court_price(uuid,uuid,uuid,integer),
  public.admin_facility_settings(uuid,uuid,time,time,integer,integer,integer),public.admin_closure(uuid,uuid,uuid,timestamptz,timestamptz,text),
  public.admin_program(uuid,uuid,uuid,public.program_kind,text,text,text,timestamptz,timestamptz,integer,integer),
  public.admin_capacity(uuid,uuid,uuid,integer),public.admin_members(uuid,uuid)
  to service_role;
