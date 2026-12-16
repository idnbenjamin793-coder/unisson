// Multichat — appel vidéo d'égal à égal (WebRTC). Les messages de mise en relation (offre, réponse,
// chemins réseau) passent par le salon chiffré ; l'image et le son vont directement d'un appareil à l'autre.
// Méthode « négociation polie » : si les deux font une offre en même temps, l'appareil « poli » cède.

// Serveurs STUN publics : ils aident chaque appareil à trouver son adresse vue d'Internet.
// Un serveur TURN (relais) rend l'appel possible sur les réseaux très fermés : on peut en ajouter un
// dans localStorage « un.turn » = [{"urls":"turn:…","username":"…","credential":"…"}].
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
    this.makingOffer = false; this.ignoreOffer = false; this.cands = []; this.mine = []; this.kicks = 0; this.closed = false;
    const pc = this.pc = new RTCPeerConnection({ iceServers: iceServers() });
    this.senders = {};
    for (const tr of stream?.getTracks() || []) this.senders[tr.kind] = pc.addTrack(tr, stream);
    pc.ontrack = ({ track, streams }) => {
      const s = streams[0] || (this.remote ||= new MediaStream());
      if (!streams[0]) s.addTrack(track);
      this.remote = s; this.onStream(s);
    };
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.closed) return;
      const c = candidate.toJSON(); this.mine.push(c); if (this.mine.length > 40) this.mine.shift(); // gardés pour les renvoyer si un relais les perd
      this.send({ cand: c });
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
  async signal({ sdp, cand }) {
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
      } else if (cand) {
        // un chemin peut arriver avant l'offre (trois relais, pas forcément dans l'ordre)
        if (!pc.remoteDescription) { this.cands.push(cand); return; }
        await pc.addIceCandidate(cand).catch(() => {});
      }
    } catch { /* message tardif ou en double : on l'ignore */ }
  }
  // changer de caméra, de filtre ou de micro sans recommencer l'appel
  async replace(kind, track) {
    const s = this.senders[kind];
    if (s) await s.replaceTrack(track).catch(() => {});
  }
  // Rien ne passe encore : un message s'est sans doute perdu en route. Offre restée sans réponse → on la renvoie ;
  // offre et réponse échangées mais aucun chemin essayé → nos chemins réseau se sont perdus : on les renvoie ;
  // toujours rien la fois d'après → on relance la recherche d'un chemin (le côté qui mène d'abord, puis l'autre aussi).
  kick() {
    const pc = this.pc;
    if (this.closed) return;
    const n = this.kicks++;
    if (pc.signalingState === 'have-local-offer' && pc.localDescription) { this.send({ sdp: { type: 'offer', sdp: pc.localDescription.sdp } }); for (const c of this.mine) this.send({ cand: c }); return; }
    if (pc.signalingState !== 'stable' || !pc.remoteDescription) return;
    if (n === 0 || (n === 1 && this.polite)) { for (const c of this.mine) this.send({ cand: c }); return; }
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
    this.closed = true;
    try { this.pc.close(); } catch { /* déjà fermé */ }
  }
}
