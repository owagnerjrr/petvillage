// Conexão da corrida ao vivo. Usa a Ably (tempo real) com um token pedido ao nosso servidor, válido só para a sala.
// Para os testes automáticos existe um modo local (BroadcastChannel) que troca mensagens entre abas do mesmo navegador.
let ablyLoad = null;
function loadAbly() {
  if (globalThis.AblyPubSub) return Promise.resolve(globalThis.AblyPubSub);
  return ablyLoad ??= new Promise((ok, fail) => { const s = document.createElement('script'); s.src = '/vendor/ably.min.js'; s.onload = () => ok(globalThis.AblyPubSub); s.onerror = () => { ablyLoad = null; fail(new Error('Não foi possível carregar a conexão ao vivo')); }; document.head.append(s); });
}

// Retorna { publish(name, data), onMessage(cb), onPresence(cb), members(), close() }
export async function connectLive({ roomId, me, token, info, call, debug }) {
  const channelName = 'kart:live:' + roomId;
  if (globalThis.__pvLiveLocal) return localTransport(channelName, me, info);
  const Ably = await loadAbly();
  // Limpa lembranças antigas da Ably neste aparelho (transporte preferido e recuperação de conexão de tentativas anteriores).
  for (const st of [globalThis.localStorage, globalThis.sessionStorage]) try { for (const k of ['ably-transport-preference', 'ably-connection-recovery']) st?.removeItem(k); } catch { }
  let first = token;
  // Cliente de aparelho (@ably/pubsub-device 3.x): é o que a Ably exige nas contas novas.
  const client = Ably.createClient({
    clientId: me, echoMessages: false, closeOnUnload: true,
    authCallback: async (_p, cb) => { try { if (first) { const t = first; first = null; return cb(null, t); } const r = await call('kart_live_token', { roomId }); cb(null, r.token); } catch (e) { cb(e.message || 'erro', null); } },
  });
  // Espera a conexão abrir; se a Ably recusar, mostra o motivo de verdade (código e mensagem).
  // Diário da conexão (estados e códigos da Ably, sem dados pessoais): se não conectar, vai para o log do servidor.
  const t0 = Date.now(), diary = [], code = () => [...diary].reverse().find(d => d.c)?.c;
  client.connection.on(st => { diary.push({ t: Date.now() - t0, s: st.current, c: st.reason?.code, m: st.reason?.message?.slice(0, 120), cc: st.reason?.cause?.code, cm: String(st.reason?.cause?.message || '').slice(0, 200), cs: st.reason?.cause?.statusCode }); debug?.('ably:', st.current, st.reason ? st.reason.code + ' ' + st.reason.message : ''); });
  const report = why => { try { const net = navigator.connection; fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ msg: 'ao vivo: ' + why, where: 'kart-live', url: location.pathname, v: 'diag', stack: JSON.stringify({ diary, transport: client.connection.transport?.shortName || client.connection?.connectionManager?.activeProtocol?.transport?.shortName, online: navigator.onLine, net: net ? [net.type, net.effectiveType] : null, tokenKind: token ? ('issued' in token ? 'pronto' : 'pedido') : null, tokenAge: token ? Date.now() - (token.issued || token.timestamp) : null, skew: token?.issued ? null : null }).slice(0, 1400) }) }); } catch { } };
  await new Promise((ok, fail) => {
    const t = setTimeout(() => { report('demorou'); fail(new Error('A conexão ao vivo demorou demais. Confira a internet e tente de novo.' + (code() ? ` (código ${code()})` : ''))); }, 25000);
    client.connection.on('connected', () => { clearTimeout(t); ok(); });
    // Navegador Brave com o escudo ligado: corta a conexão na hora ("rede inalcançável"). Avisa logo, sem esperar.
    client.connection.on('disconnected', st => { if (st.reason?.code === 80003 && Date.now() - t0 < 30000 && navigator.onLine !== false && navigator.brave) {
      clearTimeout(t); report('brave'); const e = new Error('brave'); e.brave = true; fail(e); } });
    client.connection.on(['failed', 'suspended'], st => { clearTimeout(t); report(st.current); fail(new Error('Não foi possível entrar na sala ao vivo. Feche o jogo, abra de novo e tente outra vez.' + (st.reason ? ` (código ${st.reason.code})` : ''))); });
  }).catch(e => { try { client.close(); } catch { } throw e; });
  // Relógio da Ably (o mesmo para todos): a largada é marcada nele, então todos largam juntos mesmo com o relógio do celular diferente.
  let offset = 0; try { const a = Date.now(), srv = await Promise.race([client.time().catch(() => NaN), new Promise(ok => setTimeout(() => ok(NaN), 4000))]), b = Date.now(); if (Number.isFinite(srv)) offset = srv - (a + b) / 2; } catch { }
  const ch = client.channels.get(channelName);
  const msgCbs = [], presCbs = [];
  await ch.subscribe(m => { for (const f of msgCbs) f(m.name, m.data, m.clientId); });
  const emitPresence = async () => { try { const list = await ch.presence.get(); for (const f of presCbs) f(list.map(p => ({ id: p.clientId, data: p.data }))); } catch { } };
  ch.presence.subscribe(() => emitPresence())?.catch?.(() => { });
  await ch.presence.enter(info);
  emitPresence();
  return {
    publish: (name, data) => { try { ch.publish(name, data)?.catch?.(() => { }); } catch { } },
    serverNow: () => Date.now() + offset,
    onMessage: f => msgCbs.push(f), onPresence: f => { presCbs.push(f); emitPresence(); },
    close: () => { try { ch.presence.leave()?.catch?.(() => { }); } catch { } try { client.close(); } catch { } },   // ao sair, erros da conexão que fecha não importam
  };
}

function localTransport(name, me, info) {
  const bc = new BroadcastChannel(name), msgCbs = [], presCbs = [], peers = new Map();
  const send = (t, d) => bc.postMessage({ t, from: me, d });
  const emit = () => { const list = [{ id: me, data: info }, ...[...peers].filter(([, v]) => Date.now() - v.at < 3000).map(([id, v]) => ({ id, data: v.data }))]; for (const f of presCbs) f(list); };
  bc.onmessage = e => { const { t, from, d } = e.data; if (from === me) return;
    if (t === 'hello' || t === 'here') { const isNew = !peers.has(from); peers.set(from, { data: d, at: Date.now() }); if (t === 'hello') send('here', info); if (isNew) emit(); return; }
    if (t === 'bye') { peers.delete(from); emit(); return; }
    for (const f of msgCbs) f(d.name, d.data, from); };
  send('hello', info); const iv = setInterval(() => send('here', info), 1000);
  return { serverNow: () => Date.now(), publish: (n, data) => send('m', { name: n, data }), onMessage: f => msgCbs.push(f), onPresence: f => { presCbs.push(f); emit(); }, close: () => { clearInterval(iv); send('bye'); bc.close(); } };
}
