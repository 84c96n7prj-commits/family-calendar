-- 우리집 공유 캘린더 Supabase 스키마
-- Supabase 대시보드 > SQL Editor에 이 파일 전체를 붙여넣고 실행하세요.
-- 실행한 뒤, 파일 맨 아래 안내대로 가족 비밀키를 한 번 설정해야 합니다.
--
-- 보안 설계:
-- - anon / authenticated 역할은 events, family_config 테이블에 직접 접근할 수 없습니다.
-- - 브라우저는 anon public key로 아래 RPC 함수만 호출할 수 있습니다.
-- - 각 RPC는 가족 비밀키의 SHA-256 해시를 비교한 뒤에만 읽거나 씁니다.
-- - 비밀키 원문은 DB에 저장하지 않고 해시만 저장합니다.
-- - 링크(#key=가족비밀키)를 아는 사람은 누구나 일정을 보고 수정할 수 있습니다.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  event_date date not null,
  start_time time,
  end_time time,
  all_day boolean not null default false,
  member_name text check (member_name is null or char_length(member_name) <= 40),
  category text not null default '기타'
    check (category in ('가족', '약속', '병원', '학교/일', '생일', '기타')),
  memo text check (memo is null or char_length(memo) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (all_day or start_time is null or end_time is null or end_time > start_time)
);

create index if not exists events_event_date_idx
  on public.events (event_date, start_time);

-- 가족 비밀키 해시만 보관하는 비공개 설정 테이블입니다.
create table if not exists public.family_config (
  id integer primary key check (id = 1),
  secret_hash text not null
);

alter table public.events enable row level security;
alter table public.family_config enable row level security;

-- 직접 테이블 접근을 모두 막습니다. RLS 정책을 만들지 않으므로 기본 거부입니다.
revoke all on table public.events from public, anon, authenticated;
revoke all on table public.family_config from public, anon, authenticated;

create or replace function public.list_events(p_secret text)
returns setof public.events
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_secret is null or not exists (
    select 1
    from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  return query
  select *
  from public.events
  order by event_date, all_day desc, start_time nulls last, created_at;
end;
$$;

create or replace function public.upsert_event(
  p_secret text,
  p_id uuid,
  p_title text,
  p_event_date date,
  p_start_time time,
  p_end_time time,
  p_all_day boolean,
  p_member_name text,
  p_category text,
  p_memo text
)
returns public.events
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  saved public.events;
begin
  if p_secret is null or not exists (
    select 1
    from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  if p_title is null or char_length(trim(p_title)) = 0 then
    raise exception 'title is required';
  end if;
  if p_event_date is null then
    raise exception 'event date is required';
  end if;

  insert into public.events (
    id, title, event_date, start_time, end_time, all_day,
    member_name, category, memo, updated_at
  ) values (
    coalesce(p_id, gen_random_uuid()),
    trim(p_title),
    p_event_date,
    case when coalesce(p_all_day, false) then null else p_start_time end,
    case when coalesce(p_all_day, false) then null else p_end_time end,
    coalesce(p_all_day, false),
    nullif(trim(coalesce(p_member_name, '')), ''),
    coalesce(nullif(trim(coalesce(p_category, '')), ''), '기타'),
    nullif(trim(coalesce(p_memo, '')), ''),
    now()
  )
  on conflict (id) do update set
    title = excluded.title,
    event_date = excluded.event_date,
    start_time = excluded.start_time,
    end_time = excluded.end_time,
    all_day = excluded.all_day,
    member_name = excluded.member_name,
    category = excluded.category,
    memo = excluded.memo,
    updated_at = now()
  returning * into saved;

  return saved;
end;
$$;

create or replace function public.delete_event(p_secret text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  deleted_count integer;
begin
  if p_secret is null or not exists (
    select 1
    from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  delete from public.events where id = p_id;
  get diagnostics deleted_count = row_count;
  return deleted_count > 0;
end;
$$;

-- RPC 실행 권한만 anon / authenticated에 줍니다. 테이블 직접 권한은 주지 않습니다.
revoke all on function public.list_events(text) from public;
revoke all on function public.upsert_event(text, uuid, text, date, time, time, boolean, text, text, text) from public;
revoke all on function public.delete_event(text, uuid) from public;

grant execute on function public.list_events(text) to anon, authenticated;
grant execute on function public.upsert_event(text, uuid, text, date, time, time, boolean, text, text, text) to anon, authenticated;
grant execute on function public.delete_event(text, uuid) to anon, authenticated;

-- ============================================================
-- 가족 비밀키 설정 (위 SQL을 실행한 뒤, 아래 문장을 따로 실행하세요)
-- '여기에-가족-비밀키' 부분을 가족끼리만 아는 길고 추측하기 어려운 값으로 바꾸세요.
-- 예: momonga-family-2026-긴-무작위-문자열
-- 이 비밀키는 카톡 고정 링크의 #key= 뒤에 그대로 들어갑니다.
-- ============================================================
-- insert into public.family_config (id, secret_hash)
-- values (1, encode(extensions.digest('여기에-가족-비밀키', 'sha256'), 'hex'))
-- on conflict (id) do update set secret_hash = excluded.secret_hash;
-- 유나네 가족일정: 생필품 부탁 탭 추가 SQL
-- Supabase 대시보드 > SQL Editor에 이 파일 전체를 붙여넣고 한 번만 실행하세요.
-- 기존 일정(events)과 가족 비밀키는 그대로 유지됩니다.

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  item_name text not null check (char_length(trim(item_name)) between 1 and 120),
  quantity text check (quantity is null or char_length(quantity) <= 40),
  requester_name text check (requester_name is null or char_length(requester_name) <= 40),
  memo text check (memo is null or char_length(memo) <= 1000),
  is_ordered boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shopping_items_created_idx
  on public.shopping_items (is_ordered, created_at desc);

alter table public.shopping_items enable row level security;
revoke all on table public.shopping_items from public, anon, authenticated;

create or replace function public.list_shopping_items(p_secret text)
returns setof public.shopping_items
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_secret is null or not exists (
    select 1 from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  return query
  select * from public.shopping_items
  order by is_ordered asc, created_at desc;
end;
$$;

create or replace function public.upsert_shopping_item(
  p_secret text,
  p_id uuid,
  p_item_name text,
  p_quantity text,
  p_requester_name text,
  p_memo text,
  p_is_ordered boolean
)
returns public.shopping_items
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  saved public.shopping_items;
begin
  if p_secret is null or not exists (
    select 1 from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  if p_item_name is null or char_length(trim(p_item_name)) = 0 then
    raise exception 'item name is required';
  end if;

  insert into public.shopping_items (
    id, item_name, quantity, requester_name, memo, is_ordered, updated_at
  ) values (
    coalesce(p_id, gen_random_uuid()),
    trim(p_item_name),
    nullif(trim(coalesce(p_quantity, '')), ''),
    nullif(trim(coalesce(p_requester_name, '')), ''),
    nullif(trim(coalesce(p_memo, '')), ''),
    coalesce(p_is_ordered, false),
    now()
  )
  on conflict (id) do update set
    item_name = excluded.item_name,
    quantity = excluded.quantity,
    requester_name = excluded.requester_name,
    memo = excluded.memo,
    is_ordered = excluded.is_ordered,
    updated_at = now()
  returning * into saved;

  return saved;
end;
$$;

create or replace function public.delete_shopping_item(p_secret text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  deleted_count integer;
begin
  if p_secret is null or not exists (
    select 1 from public.family_config
    where id = 1
      and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'invalid family secret' using errcode = '28000';
  end if;

  delete from public.shopping_items where id = p_id;
  get diagnostics deleted_count = row_count;
  return deleted_count > 0;
end;
$$;

revoke all on function public.list_shopping_items(text) from public;
revoke all on function public.upsert_shopping_item(text, uuid, text, text, text, text, boolean) from public;
revoke all on function public.delete_shopping_item(text, uuid) from public;

grant execute on function public.list_shopping_items(text) to anon, authenticated;
grant execute on function public.upsert_shopping_item(text, uuid, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.delete_shopping_item(text, uuid) to anon, authenticated;
