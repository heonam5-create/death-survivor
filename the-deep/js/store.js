// 설정·기록 저장 (localStorage — 실패해도 게임은 계속)
const KEY_S = 'thedeep.settings.v1';
const KEY_R = 'thedeep.records.v1';
const DEF = { nickname: '', avatar: 0, bgmOn: true, sfxOn: true, bgmVol: 0.1, sfxVol: 0.8, animSpeed: 1, confirmBuy: true, tutorialSeen: false };

function load(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

export const settings = { ...DEF, ...load(KEY_S, {}) };
// 배경음 기본 볼륨 10으로 변경(이전 저장값 1회 이전)
if (!settings.bgmV2) { settings.bgmVol = 0.1; settings.bgmV2 = true; save(KEY_S, settings); }
export function saveSettings() { save(KEY_S, settings); }

export function getRecords() { return load(KEY_R, []); }
export function addRecord(r) {
  const list = getRecords();
  list.unshift({ ...r, at: Date.now() });
  save(KEY_R, list.slice(0, 100));
}
export function clearRecords() { save(KEY_R, []); }
