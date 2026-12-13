// Téléphone qui sort de veille ou change de réseau : les relais sont vérifiés et rappelés tout de suite.
import test from 'node:test';
import assert from 'node:assert/strict';

// Faux relais MQTT derrière un faux WebSocket : répond à CONNECT (CONNACK) et à PING (PINGRESP), sauf s'il est « mort ».
class FakeWS {
  constructor(url) { FakeWS.all.push(this); this.url = url; this.readyState = 0; this.dead = false; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 1); }
  send(b) {
    if (this.dead) return;
    const type = b[0] >> 4, reply = type === 1 ? [0x20, 2, 0, 0] : type === 12 ? [0xD0, 0] : null;
    if (reply) setTimeout(() => this.onmessage?.({ data: new Uint8Array(reply).buffer }), 2);
  }
  close() { this.readyState = 3; this.closed = true; setTimeout(() => this.onclose?.(), 1); }
}
FakeWS.all = [];
globalThis.WebSocket = FakeWS;
const { MqttClient, Bus } = await import('../js/net.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 1000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await sleep(5); return f(); };

test('un relais en attente de nouvel essai (jusqu’à 30 s) est rappelé tout de suite au retour sur l’appli', async () => {
  FakeWS.all = [];
  const c = new MqttClient('wss://relais.test/mqtt');
  c.connect();
  assert.ok(await until(() => c.state === 'open'));
  // la connexion tombe plusieurs fois : le prochain essai est loin
  c.retry = 5; c.ws.close();
  assert.ok(await until(() => c.state === 'down'));
  const n = FakeWS.all.length;
  c.wake();
  assert.equal(FakeWS.all.length, n + 1, 'nouvelle connexion sans attendre');
  assert.ok(await until(() => c.state === 'open'), 'reconnecté');
  assert.equal(c.retry, 0);
  c.close();
});

test('une connexion morte qui a l’air ouverte est remplacée quand le relais ne répond plus au « ping »', async () => {
  FakeWS.all = [];
  const c = new MqttClient('wss://relais.test/mqtt');
  c.connect();
  assert.ok(await until(() => c.state === 'open'));
  const old = c.ws;
  old.dead = true; // le téléphone a changé de réseau : plus rien ne passe, mais rien ne le dit
  c._probe(40);
  assert.ok(await until(() => c.ws && c.ws !== old && c.state === 'open'), 'nouvelle connexion ouverte');
  assert.ok(old.closed, 'l’ancienne est fermée');
  c.close();
});

test('une connexion vivante n’est pas touchée par la vérification', async () => {
  FakeWS.all = [];
  const c = new MqttClient('wss://relais.test/mqtt');
  c.connect();
  assert.ok(await until(() => c.state === 'open'));
  const ws = c.ws;
  c._probe(40);
  await sleep(80);
  assert.equal(c.ws, ws); assert.equal(FakeWS.all.length, 1);
  c.wake(); await sleep(20); // au premier plan : un simple « ping »
  assert.equal(c.ws, ws);
  c.close();
});

test('un relais arrêté exprès (appli fermée, page quittée) n’est pas rappelé ; le bus réveille tous les relais', async () => {
  FakeWS.all = [];
  const c = new MqttClient('wss://relais.test/mqtt');
  c.wake();
  assert.equal(FakeWS.all.length, 0, 'jamais démarré : rien');
  const bus = new Bus([{ url: 'wss://a.test/mqtt' }, { url: 'wss://b.test/mqtt' }]);
  bus.start();
  assert.ok(await until(() => bus.clients.every(x => x.state === 'open')));
  for (const x of bus.clients) { x.retry = 4; x.ws.close(); }
  assert.ok(await until(() => bus.clients.every(x => x.state === 'down')));
  bus.wake();
  assert.ok(await until(() => bus.clients.every(x => x.state === 'open'), 300), 'les deux relais reviennent ensemble');
  bus.stop();
  const n = FakeWS.all.length;
  bus.wake(); await sleep(20);
  assert.equal(FakeWS.all.length, n, 'arrêté : pas rappelé');
});
