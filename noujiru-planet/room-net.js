// ===== 部屋の通信（Supabase Realtime／テスト用の同じブラウザ内通信） =====
window.NJNet = (function () {
  function supa(code, me, cbs) {
    var C = window.NJ_CONFIG || {};
    var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: false } });
    var ch = sb.channel('nj-room-' + code, { config: { broadcast: { self: false, ack: false }, presence: { key: me.id } } });
    function list() {
      var st = ch.presenceState(), out = [];
      Object.keys(st).forEach(function (k) { var m = st[k] && st[k][0]; if (m) out.push(m); });
      return out;
    }
    ch.on('broadcast', { event: 'm' }, function (e) { cbs.msg(e.payload); })
      .on('presence', { event: 'sync' }, function () { cbs.presence(list()); })
      .subscribe(function (status) {
        if (status === 'SUBSCRIBED') { ch.track(me.meta()); cbs.status('ok'); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') cbs.status('error');
      });
    return {
      send: function (m) { return ch.send({ type: 'broadcast', event: 'm', payload: m }); },
      retrack: function () { return ch.track(me.meta()); },
      close: function () { try { sb.removeChannel(ch); } catch (e) {} }
    };
  }
  // テスト用：同じブラウザのタブ同士だけでつながる
  function local(code, me, cbs) {
    var bc = new BroadcastChannel('nj-room-' + code), seen = {};
    function pres() {
      var now = Date.now(), out = [];
      Object.keys(seen).forEach(function (k) { if (now - seen[k].at < 5000) out.push(seen[k].m); else delete seen[k]; });
      out.push(me.meta());
      cbs.presence(out);
    }
    function hello() { bc.postMessage({ k: 'p', m: me.meta() }); pres(); }
    bc.onmessage = function (e) {
      var d = e.data;
      if (d.k === 'p') { seen[d.m.id] = { m: d.m, at: Date.now() }; }
      else if (d.k === 'x') { delete seen[d.id]; pres(); }
      else if (d.k === 'b') cbs.msg(d.m);
    };
    var iv = setInterval(hello, 1500);
    setTimeout(function () { hello(); cbs.status('ok'); }, 50);
    addEventListener('pagehide', function () { bc.postMessage({ k: 'x', id: me.id }); });
    return {
      send: function (m) { bc.postMessage({ k: 'b', m: m }); return Promise.resolve(); },
      retrack: function () { hello(); return Promise.resolve(); },
      close: function () { clearInterval(iv); bc.postMessage({ k: 'x', id: me.id }); bc.close(); }
    };
  }
  function ready() {
    var C = window.NJ_CONFIG || {};
    if (new URLSearchParams(location.search).get('local') === '1') return 'local';
    if (/^https:\/\/[^\s]+$/.test(C.SUPABASE_URL || '') && C.SUPABASE_KEY && !/ここに/.test(C.SUPABASE_KEY) && window.supabase) return 'supa';
    return '';
  }
  return {
    mode: ready,
    connect: function (code, me, cbs) { return ready() === 'local' ? local(code, me, cbs) : supa(code, me, cbs); },
    uid: function () {
      return crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2));
    }
  };
})();
