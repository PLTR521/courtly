insert into public.facilities(id,name) values ('10000000-0000-4000-8000-000000000001','COURTLY 성수') on conflict do nothing;
insert into public.courts(id,facility_id,name,hourly_price) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','코트 01',32000),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','코트 02',36000)
  on conflict do nothing;
insert into public.programs(id,court_id,kind,title,description,host,starts_at,ends_at,capacity,fee)
select id::uuid, court::uuid, kind::public.program_kind, title, description, host,
  (day + hour::time) at time zone 'Asia/Seoul', (day + hour::time + interval '90 minutes') at time zone 'Asia/Seoul', capacity, fee
from (values
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','open_play','퇴근 후 테니스','랠리가 가능한 입문·초급자를 위한 저녁 더블스.','한서윤',1,'19:00',8,18000),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','open_play','모닝 랠리 클럽','가볍게 몸을 풀고 호흡을 맞추는 아침 모임.','이준호',3,'09:00',6,16000),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','lesson','첫 테니스 레슨','그립부터 포핸드까지. 라켓을 처음 잡는 분을 위한 소그룹 레슨.','김유진',2,'11:00',4,45000),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','lesson','더블스 풋워크','복식 경기에서 필요한 위치와 이동을 연습합니다.','김유진',4,'14:00',6,39000)
) as demo(id,court,kind,title,description,host,days,hour,capacity,fee)
cross join lateral (select (now() at time zone 'Asia/Seoul')::date + demo.days as day) d
on conflict do nothing;
