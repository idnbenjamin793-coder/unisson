// Banc de mesure reproductible : node tools/bench.mjs [--quick]   (dans Edge : node tools/bench-browser.mjs)
// Mesure, depuis cette machine et ce réseau, avec le code de l'application (js/voice.js, js/net.js) :
//   1. traduction : chaque service seul + le chemin réel de l'application (translate : relais Google puis secours)
//   2. voix en ligne (Google translate_tts) : temps jusqu'au premier octet et jusqu'au son complet
//   3. relais MQTT : connexion, puis aller-retour d'un message (publier → recevoir) sur chaque serveur
// Écrit docs/bench/<date>.json et affiche un tableau. Aucune donnée personnelle : phrases fixes, sujet MQTT aléatoire.
// Limites : Node n'a pas de voix du système ni de reconnaissance vocale ; ces étapes se mesurent dans
// l'application (unMetrics, voir js/metrics.js). Les chiffres dépendent du réseau : comparer sur la même machine.
import fs from 'node:fs';
import os from 'node:os';
import { run } from './bench-core.mjs';

const res = await run({ quick: process.argv.includes('--quick') });
res.where = 'node'; res.node = process.version; res.os = `${os.platform()} ${os.release()}`;
fs.mkdirSync('docs/bench', { recursive: true });
const f = `docs/bench/${res.date.slice(0, 10)}-node.json`;
fs.writeFileSync(f, JSON.stringify(res, null, 1));
console.log('→', f);
process.exit(0);
