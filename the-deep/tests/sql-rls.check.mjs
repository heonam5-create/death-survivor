// Supabase 스키마·RLS 검증 (실제 PostgreSQL WASM). 실행: npm i -D @electric-sql/pglite && npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const db = new PGlite();
const q = (s, p) => db.query(s, p);
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create publication supabase_realtime;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);
const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url),'utf8');
try { await db.exec(sql); await db.exec(sql); } catch(e) { console.log('SQLERR', e.message, e.position); process.exit(1);}  console.log('schema applied twice OK');
const A='11111111-1111-1111-1111-111111111111', B='22222222-2222-2222-2222-222222222222', C='33333333-3333-3333-3333-333333333333';
const room=(await q(`insert into rooms(code,host) values('ABCDE',$1) returning id`,[A])).rows[0].id;
await q(`insert into room_players(room_id,user_id,seat,nickname) values($1,$2,0,'a'),($1,$3,1,'b')`,[room,A,B]);
// service_role commit
await db.exec(`set role service_role`);
let r=await q(`select deep_commit($1,0,'{"x":1}'::jsonb,'{"pub":1}'::jsonb,$2::jsonb,'playing') as ok`,[room, JSON.stringify([{user_id:A,seat:0,hand:['c1'],cards:{c1:'oars'}},{user_id:B,seat:1,hand:['c9'],cards:{}}])]);
console.log('commit v0 ->', r.rows[0].ok);
r=await q(`select deep_commit($1,0,'{"x":2}'::jsonb,'{}'::jsonb,'[]'::jsonb,'playing') as ok`,[room]);
console.log('stale commit ->', r.rows[0].ok);
await db.exec(`reset role`);
const as = async (uid, s, p) => { await db.exec(`set role authenticated`); await db.exec(`select set_config('request.jwt.claim.sub','${uid}',false)`); try { return (await q(s,p)).rows; } catch(e){ return 'ERR: '+e.message; } finally { await db.exec('reset role'); } };
console.log('A rooms', (await as(A,'select code,version,status from rooms')));
console.log('C rooms (not member)', (await as(C,'select code from rooms')));
console.log('A private', (await as(A,'select user_id,hand from player_private')));
console.log('B private', (await as(B,'select user_id,hand from player_private')));
console.log('A secrets', (await as(A,'select * from game_secrets')));
console.log('A update rooms', (await as(A,`update rooms set version=99 returning id`)));
console.log('A insert player', (await as(A,`insert into room_players(room_id,user_id,seat) values('${room}','${C}',2)`)));
console.log('A call commit', (await as(A,`select deep_commit('${room}',1,'{}','{}','[]','over')`)));
console.log('A players', (await as(A,'select nickname from room_players order by seat')));
