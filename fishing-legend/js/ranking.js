/* FISHING LEGEND — 랭킹
   현재는 LocalProvider(브라우저 저장)만 사용합니다.
   서버를 추가할 때는 같은 인터페이스(submit/top)를 가진 RemoteProvider 를 구현해
   FL.Rank.setProvider() 로 교체하면 됩니다. GitHub Pages 만으로는 온라인 랭킹이 동작하지 않습니다. */
FL.Rank = (function () {
  const LocalProvider = {
    name: 'local',
    submit(entry) {
      const r = FL.S.records;
      r.weight.push(entry); r.weight.sort((a, b) => b.w - a.w); r.weight = r.weight.slice(0, 20);
      r.value.push(entry); r.value.sort((a, b) => b.price - a.price); r.value = r.value.slice(0, 20);
      return Promise.resolve(true);
    },
    top(kind, n) { return Promise.resolve((FL.S.records[kind] || []).slice(0, n || 10)); },
  };
  // 서버 연동용 자리 (미구현): fetch(`${endpoint}/scores`, { method:'POST', body: JSON.stringify(entry) })
  const RemoteProviderStub = {
    name: 'remote', endpoint: null,
    submit() { return Promise.reject(new Error('온라인 랭킹 서버가 설정되지 않았습니다')); },
    top() { return Promise.resolve([]); },
  };
  let provider = LocalProvider;
  function entryOf(f) { return { id: f.id, w: f.w, l: f.l, r: f.r, v: f.v || '', price: f.price, region: FL.DATA.FISH[f.id].region, ts: Date.now() }; }
  return {
    submit(f) { return provider.submit(entryOf(f)).catch(() => LocalProvider.submit(entryOf(f))); },
    top(kind, n) { return provider.top(kind, n); },
    setProvider(p) { provider = p; },
    LocalProvider, RemoteProviderStub,
  };
})();
