// ---- Supabase Edge Function 진입점 (build-edge.mjs가 엔진·AI·서버 로직과 합쳐 index.ts를 만든다) ----
import { createClient } from 'npm:@supabase/supabase-js@2';

registerCards(CARD_DATA);

const URL_ = Deno.env.get('SUPABASE_URL');
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ANON = Deno.env.get('SUPABASE_ANON_KEY');
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const store = {
  async getRoomByCode(code) { return must(await admin.from('rooms').select('*').eq('code', code).maybeSingle()); },
  async getRoom(id) { return must(await admin.from('rooms').select('*').eq('id', id).maybeSingle()); },
  async insertRoom(r) { return must(await admin.from('rooms').insert(r).select().single()); },
  async touchRoom(id) { must(await admin.from('rooms').update({ updated_at: new Date().toISOString() }).eq('id', id)); },
  async setHost(id, u) { must(await admin.from('rooms').update({ host: u }).eq('id', id)); },
  async deleteRoom(id) { must(await admin.from('rooms').delete().eq('id', id)); },
  async getPlayers(id) { return must(await admin.from('room_players').select('*').eq('room_id', id)); },
  async upsertPlayer(p) {
    const { error } = await admin.from('room_players').upsert(p, { onConflict: 'room_id,user_id' });
    if (error) throw new ServerError(error.code === '23505' ? '자리가 겹쳤습니다. 다시 시도하세요.' : error.message, 409);
  },
  async deletePlayer(id, u) { must(await admin.from('room_players').delete().eq('room_id', id).eq('user_id', u)); },
  async getSecret(id) { const r = must(await admin.from('game_secrets').select('state').eq('room_id', id).maybeSingle()); return r ? r.state : null; },
  async commit(id, expected, { state, public: pub, privates, status }) {
    return must(await admin.rpc('deep_commit', { p_room: id, p_expected: expected, p_state: state, p_public: pub, p_private: privates, p_status: status }));
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: { user } } = await userClient.auth.getUser(token);
    const body = await req.json();
    const out = await handle(store, user?.id, body);
    return json(out);
  } catch (e) {
    const status = e instanceof ServerError ? e.status : 500;
    if (status === 500) console.error(e);
    return json({ error: e.message || '서버 오류' }, status);
  }
});
