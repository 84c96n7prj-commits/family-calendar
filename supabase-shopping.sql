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
