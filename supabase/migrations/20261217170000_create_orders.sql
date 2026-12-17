-- 한마디 오더 주문 보관 (PRD 6번·7번)
-- 대화 전체는 저장하지 않고, 조리에 필요한 주문·요청 사항만 남긴다. 24시간이 지나면 지운다.

-- 주문서: 같은 테이블의 확정 전 주문은 한 장으로 합친다
create table public.order_tickets (
  id text primary key,
  table_no text not null check (table_no ~ '^[1-9][0-9]{0,2}$'),
  status text not null check (status in ('pending', 'returned', 'confirmed', 'closed')),
  is_addition boolean not null default false,
  -- 휴대폰별 주문(메뉴·수량·요청 사항·알레르기 표시)
  submissions jsonb not null check (jsonb_typeof(submissions) = 'array'),
  -- 바뀔 때마다 1씩 오른다. 동시에 고칠 때 먼저 저장된 내용을 덮어쓰지 않게 한다
  version integer not null check (version >= 1),
  first_visit_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  confirmed_at timestamptz
);

-- 한 테이블에 확정 전 주문서는 한 장만 있을 수 있다(휴대폰 2대가 동시에 첫 주문을 보내도 나뉘지 않게)
create unique index order_tickets_one_open_per_table
  on public.order_tickets (table_no) where status in ('pending', 'returned');
create index order_tickets_created_at on public.order_tickets (created_at desc);

-- 테이블별, 아직 주문서에 쓰이지 않은 QR 첫 접속 시각
create table public.table_visits (
  table_no text primary key check (table_no ~ '^[1-9][0-9]{0,2}$'),
  first_visit_at timestamptz not null
);

-- 접근 차단: 공개 키(anon·authenticated)로는 읽기도 쓰기도 할 수 없다. 서버만 비밀 키로 쓴다.
alter table public.order_tickets enable row level security;
alter table public.table_visits enable row level security;
revoke all on public.order_tickets, public.table_visits from anon, authenticated;
grant select, insert, update, delete on public.order_tickets, public.table_visits to service_role;

-- 자동 삭제: 아무도 앱을 쓰지 않아도 10분마다 기한이 지난 기록을 지운다(주문 24시간, 접속 시각 2시간)
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'hanmadi-delete-old-orders',
  '*/10 * * * *',
  $$
    delete from public.order_tickets where created_at < now() - interval '24 hours';
    delete from public.table_visits where first_visit_at < now() - interval '2 hours';
  $$
);
