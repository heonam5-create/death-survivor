/* 랩피(Rapfi) 엔진을 별도 스레드에서 돌리는 일꾼 */
var Engine = null;
self.onmessage = function (e) {
  var m = e.data;
  if (m.type === 'init') {
    var dir = m.dir;
    try {
      self.importScripts(dir + m.script);
    } catch (err) {
      self.postMessage({ type: 'fail', data: 'script: ' + err });
      return;
    }
    self.Rapfi({
      locateFile: function (url) { return /\.data$/.test(url) ? dir + 'rapfi.data' : dir + url; },
      onReceiveStdout: function (o) { self.postMessage({ type: 'out', data: o }); },
      onReceiveStderr: function (o) { self.postMessage({ type: 'err', data: o }); },
      onExit: function (c) { self.postMessage({ type: 'exit', data: c }); },
      setStatus: function (s) { self.postMessage({ type: 'status', data: s }); },
      wasmMemory: new WebAssembly.Memory({ initial: 1024, maximum: 8192 })
    }).then(function (inst) {
      Engine = inst;
      self.postMessage({ type: 'ready' });
    }, function (err) {
      self.postMessage({ type: 'fail', data: 'init: ' + err });
    });
  } else if (m.type === 'cmd') {
    if (!Engine) return;
    var list = m.data;
    for (var i = 0; i < list.length; i++) Engine.sendCommand(list[i]);
  }
};
