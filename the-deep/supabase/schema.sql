-- THE DEEP 온라인 대전 — Supabase 데이터베이스 + RLS
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run 하세요. (여러 번 실행해도 안전)


-- 방
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host uuid not null,
  status text not null default 'lobby' check (status in ('lobby','playing','over')),
  max_players int not null default 3 check (max_players between 2 and 4),
  version int not null default 0,
  public_state jsonb,                -- 모두에게 공개되는 정보만 (손패·덱 순서 없음)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 방 참가자
create table if not exists public.room_players (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null,
  seat int not null,
  nickname text not null default '선원',
  avatar int not null default 0,
  ready boolean not null default false,
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat)
);

-- 전체 게임 상태(덱 순서·난수 포함) — 클라이언트는 절대 읽을 수 없음
create table if not exists public.game_secrets (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- 플레이어별 비공개 정보(내 손패) — 본인만 읽을 수 있음
create table if not exists public.player_private (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null,
  seat int not null,
  hand jsonb not null default '[]',
  cards jsonb not null default '{}',
  version int not null default 0,
  primary key (room_id, user_id)
);

create index if not exists room_players_user_idx on public.room_players(user_id);

-- ===== RLS =====
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.game_secrets enable row level security;
alter table public.player_private enable row level security;

-- 내가 속한 방인지 (정책 안의 재귀를 피하려고 security definer 함수 사용)
create or replace function public.is_room_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid());
$$;
revoke all on function public.is_room_member(uuid) from public;
grant execute on function public.is_room_member(uuid) to authenticated;

drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms for select to authenticated using (public.is_room_member(id));

drop policy if exists room_players_select on public.room_players;
create policy room_players_select on public.room_players for select to authenticated using (public.is_room_member(room_id));

drop policy if exists player_private_select on public.player_private;
create policy player_private_select on public.player_private for select to authenticated using (user_id = auth.uid());

-- game_secrets: 정책 없음 = 클라이언트 접근 불가 (service_role만)
-- insert/update/delete 정책도 없음 = 클라이언트는 어떤 테이블에도 직접 쓸 수 없음. 모든 변경은 Edge Function(service_role)이 처리.

revoke insert, update, delete on public.rooms, public.room_players, public.game_secrets, public.player_private from anon, authenticated;
revoke select on public.game_secrets from anon, authenticated;

-- ===== 원자적 커밋 (버전 확인 → 상태/공개/비공개를 한 트랜잭션으로) =====
create or replace function public.deep_commit(p_room uuid, p_expected int, p_state jsonb, p_public jsonb, p_private jsonb, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  update public.rooms set version = version + 1, public_state = p_public, status = p_status, updated_at = now()
   where id = p_room and version = p_expected;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return false; end if;
  insert into public.game_secrets(room_id, state, updated_at) values (p_room, p_state, now())
    on conflict (room_id) do update set state = excluded.state, updated_at = now();
  insert into public.player_private(room_id, user_id, seat, hand, cards, version)
    select p_room, (x->>'user_id')::uuid, (x->>'seat')::int, coalesce(x->'hand','[]'::jsonb), coalesce(x->'cards','{}'::jsonb), p_expected + 1
      from jsonb_array_elements(p_private) as x
    on conflict (room_id, user_id) do update set seat = excluded.seat, hand = excluded.hand, cards = excluded.cards, version = excluded.version;
  return true;
end $$;
revoke all on function public.deep_commit(uuid,int,jsonb,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.deep_commit(uuid,int,jsonb,jsonb,jsonb,text) to service_role;

-- ===== 실시간 구독 =====
do $$ begin
  begin alter publication supabase_realtime add table public.rooms; exception when duplicate_object then null; when undefined_object then null; end;
  begin alter publication supabase_realtime add table public.room_players; exception when duplicate_object then null; when undefined_object then null; end;
  begin alter publication supabase_realtime add table public.player_private; exception when duplicate_object then null; when undefined_object then null; end;
end $$;

-- ===== 오래된 방 정리 (선택: 대시보드 → Database → Cron 에서 매일 실행하도록 등록 가능) =====
create or replace function public.deep_cleanup() returns void language sql security definer set search_path = public as $$
  delete from public.rooms where updated_at < now() - interval '3 days';
$$;
revoke all on function public.deep_cleanup() from public, anon, authenticated;
