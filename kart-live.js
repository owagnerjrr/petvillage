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
  let first = token;
  // Cliente de aparelho (@ably/pubsub-device 3.x): é o que a Ably exige nas contas novas.
  const client = Ably.createClient({
    clientId: me, echoMessages: false, closeOnUnload: true,
    authCallback: async (_p, cb) => { try { if (first) { const t = first; first = null; return cb(null, t); } const r = await call('kart_live_token', { roomId }); cb(null, r.token); } catch (e) { cb(e.message || 'erro', null); } },
  });
  // Espera a conexão abrir; se a Ably recusar, mostra o motivo de verdade (código e mensagem).
  client.connection.on(st => debug?.('ably:', st.current, st.reason ? st.reason.code + ' ' + st.reason.message : ''));
  await new Promise((ok, fail) => {
    const t = setTimeout(() => { fail(new Error('A conexão ao vivo demorou demais. Confira a internet e tente de novo.')); }, 20000);
    client.connection.on('connected', () => { clearTimeout(t); ok(); });
    client.connection.on(['failed', 'suspended'], st => { clearTimeout(t); fail(new Error('Não foi possível entrar na sala ao vivo. Feche o jogo, abra de novo e tente outra vez.' + (st.reason ? ` (código ${st.reason.code})` : ''))); });
  }).catch(e => { try { client.close(); } catch { } throw e; });
  const ch = client.channels.get(channelName);
  const msgCbs = [], presCbs = [];
  await ch.subscribe(m => { for (const f of msgCbs) f(m.name, m.data, m.clientId); });
  const emitPresence = async () => { try { const list = await ch.presence.get(); for (const f of presCbs) f(list.map(p => ({ id: p.clientId, data: p.data }))); } catch { } };
  ch.presence.subscribe(() => emitPresence());
  await ch.presence.enter(info);
  emitPresence();
  return {
    publish: (name, data) => { try { ch.publish(name, data); } catch { } },
    onMessage: f => msgCbs.push(f), onPresence: f => { presCbs.push(f); emitPresence(); },
    close: () => { try { ch.presence.leave(); } catch { } try { client.close(); } catch { } },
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
  return { publish: (n, data) => send('m', { name: n, data }), onMessage: f => msgCbs.push(f), onPresence: f => { presCbs.push(f); emit(); }, close: () => { clearInterval(iv); send('bye'); bc.close(); } };
}
