// Multichat — appel vidéo d'égal à égal (WebRTC). Les messages de mise en relation (offre, réponse,
// chemins réseau) passent par le salon chiffré ; l'image et le son vont directement d'un appareil à l'autre.
// Méthode « négociation polie » : si les deux font une offre en même temps, l'appareil « poli » cède.

// Serveurs STUN publics : ils aident chaque appareil à trouver son adresse vue d'Internet.
// Un serveur TURN (relais) rend l'appel possible sur les réseaux très fermés : on peut en ajouter un
// dans localStorage « un.turn » = [{"urls":"turn:…","username":"…","credential":"…"}].
const MAX_CANDS = 30; // comme js/net.js : un message « tous mes chemins » en porte 30 au plus
export const STUN = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
export function iceServers() {
  let extra = [];
  try { extra = JSON.parse(localStorage.getItem('un.turn') || '[]'); } catch { extra = []; }
  return [...STUN, ...(Array.isArray(extra) ? extra : [])];
}
export const canCall = typeof RTCPeerConnection === 'function' && !!navigator.mediaDevices?.getUserMedia;

export class Peer {
  // send(o) : envoie { sdp } ou { cand } à l'autre ; polite : cède en cas d'offres croisées
  constructor({ send, polite, stream, onStream = () => {}, onState = () => {} }) {
    Object.assign(this, { send, polite, onStream, onState });
    this.makingOffer = false; this.ignoreOffer = false; this.cands = []; this.mine = []; this.kicks = 0; this.closed = false; this.bt = []; this.found = 0;
    const pc = this.pc = new RTCPeerConnection({ iceServers: iceServers() });
    this.senders = {};
    for (const tr of stream?.getTracks() || []) this.senders[tr.kind] = pc.addTrack(tr, stream);
    pc.ontrack = ({ track, streams }) => {
      const s = streams[0] || (this.remote ||= new MediaStream());
      if (!streams[0]) s.addTrack(track);
      this.remote = s; this.onStream(s);
    };
    // Chaque chemin réseau part tout de suite (un par message), puis tous ensemble dans un seul message : un peu après
    // le premier, à la fin de la recherche, et encore deux fois tant que rien ne passe. Les relais publics perdent
    // parfois des messages envoyés en rafale (vu en test : 1 chemin reçu sur 8) ; sans eux, pas d'appel.
    pc.onicecandidate = ({ candidate }) => {
      if (this.closed) return;
      if (!candidate) { this._bundle(0); for (const ms of [2500, 6000]) this.bt.push(setTimeout(() => { if (!this.up) this._bundle(0); }, ms)); return; }
      this.found++;
      const c = candidate.toJSON(); this.mine.push(c); if (this.mine.length > MAX_CANDS) this.mine.shift(); // gardés pour les renvoyer
      this.send({ cand: c });
      this._bundle(700);
    };
    pc.onnegotiationneeded = async () => {
      try {
        this.makingOffer = true;
        await pc.setLocalDescription();
        if (!this.closed) this.send({ sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
      } catch { /* on réessaiera */ } finally { this.makingOffer = false; }
    };
    const st = () => {
      const s = pc.connectionState || pc.iceConnectionState;
      if (pc.iceConnectionState === 'failed') { try { pc.restartIce(); } catch { /* ancien navigateur */ } }
      this.onState(s);
    };
    pc.onconnectionstatechange = st; pc.oniceconnectionstatechange = st;
  }
  get state() { return this.pc.connectionState || this.pc.iceConnectionState; }
  // coincée : la mise en relation a commencé (offre ou réponse faite) mais aucun chemin réseau trouvé, alors
  // qu'un appareil en trouve d'habitude en moins d'une seconde
  get stuck() { return !this.closed && !!this.pc.localDescription && !this.found; }
  get up() { const s = this.state; return s === 'connected' || s === 'completed'; }
  // tous mes chemins dans un seul message (après « wait » ms sans nouveau chemin)
  _bundle(wait) {
    clearTimeout(this.bwait);
    this.bwait = setTimeout(() => { if (!this.closed && this.mine.length) this.send({ cands: this.mine.slice() }); }, wait);
  }
  async signal({ sdp, cand, cands }) {
    const pc = this.pc;
    if (this.closed) return;
    try {
      if (sdp) {
        const collision = sdp.type === 'offer' && (this.makingOffer || pc.signalingState !== 'stable');
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;
        await pc.setRemoteDescription(sdp);
        for (const c of this.cands.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (sdp.type === 'offer') {
          await pc.setLocalDescription();
          this.send({ sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
        }
      } else if (cand || cands) {
        // un chemin peut arriver avant l'offre (trois relais, pas forcément dans l'ordre) ; un chemin déjà connu : sans effet
        const l = cands || [cand];
        if (!pc.remoteDescription) { this.cands.push(...l); if (this.cands.length > 120) this.cands.splice(0, this.cands.length - 120); return; }
        for (const c of l) await pc.addIceCandidate(c).catch(() => {});
      }
    } catch { /* message tardif ou en double : on l'ignore */ }
  }
  // changer de caméra, de filtre ou de micro sans recommencer l'appel
  async replace(kind, track) {
    const s = this.senders[kind];
    if (s) await s.replaceTrack(track).catch(() => {});
    // pas encore de piste de ce genre (connexion refaite pendant que ma voix ne passait pas) : on l'ajoute
    else if (track && !this.closed) { try { this.senders[kind] = this.pc.addTrack(track); } catch { /* déjà là */ } }
  }
  // Rien ne passe encore : un message s'est sans doute perdu en route. Offre restée sans réponse → on la renvoie ;
  // offre et réponse échangées mais aucun chemin essayé → nos chemins réseau se sont perdus : on les renvoie ;
  // toujours rien la fois d'après → on relance la recherche d'un chemin (le côté qui mène d'abord, puis l'autre aussi).
  kick() {
    const pc = this.pc;
    if (this.closed) return;
    const n = this.kicks++;
    if (pc.signalingState === 'have-local-offer' && pc.localDescription) { this.send({ sdp: { type: 'offer', sdp: pc.localDescription.sdp } }); this._bundle(300); return; }
    if (pc.signalingState !== 'stable' || !pc.remoteDescription) return;
    if (n === 0 || (n === 1 && this.polite)) { this._bundle(0); return; }
    this.mine = []; try { pc.restartIce(); } catch { /* ancien navigateur */ }
  }
  // débit maximum de mon image vers cette personne (kbit/s ; 0 = libre) : à plusieurs, on l'allège
  async cap(kbps) {
    const s = this.senders.video; if (!s?.getParameters) return;
    try {
      const p = s.getParameters();
      if (!p.encodings?.length) return; // pas encore négocié
      if (kbps) p.encodings[0].maxBitrate = kbps * 1000; else delete p.encodings[0].maxBitrate;
      await s.setParameters(p);
    } catch { /* navigateur qui ne sait pas : tant pis */ }
  }
  close() {
    this.closed = true; clearTimeout(this.bwait); this.bt.forEach(clearTimeout);
    try { this.pc.close(); } catch { /* déjà fermé */ }
  }
}
