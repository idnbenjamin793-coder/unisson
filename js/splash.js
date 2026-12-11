// L'ouverture de l'appli (le mouvement est en CSS, css/app.css : même sans ce script, elle se joue et s'efface).
// Ici : le relief 3D du logo et le reflet qui le traverse, le ciel qui file (étoiles et « bonjour » du monde entier en
// profondeur), les traînées des guillemets, puis le choc : onde, étincelles, halo. Un toucher passe l'ouverture.
(() => {
  const root = document.getElementById('splash');
  if (!root) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let over = false;
  const gone = () => { over = true; root.remove(); };
  setTimeout(gone, calm ? 1500 : 3100);
  // pas pendant les essais automatiques, qui doivent pouvoir cliquer à travers
  if (!navigator.webdriver) {
    root.style.pointerEvents = 'auto';
    root.addEventListener('click', () => { root.classList.add('skip'); setTimeout(gone, 260); }, { once: true });
  }

  /* ----- le relief : des tranches du logo empilées en profondeur, de plus en plus sombres, et un reflet ----- */
  const NS = 'http://www.w3.org/2000/svg';
  const DEPTH = 18, SIDES = [[[196, 184, 160], [78, 72, 64]], [[176, 112, 44], [70, 40, 12]]];
  root.querySelectorAll('.sp-q').forEach((q, n) => {
    const face = q.querySelector('svg'), slice = fill => {
      const s = face.cloneNode(true);
      s.querySelector('defs')?.remove();
      s.querySelector('g').setAttribute('fill', fill);
      return s;
    };
    const [near, far] = SIDES[n];
    // le dos, aussi clair que la face (on le voit pendant qu'ils tournoient)
    const back = slice(`url(#${face.querySelector('linearGradient').id})`);
    back.style.transform = `translateZ(${-(DEPTH + 1) * 1.5}px)`;
    q.insertBefore(back, face);
    for (let i = DEPTH; i > 0; i--) {
      const k = (i - 1) / (DEPTH - 1), c = near.map((v, j) => Math.round(v + (far[j] - v) * k));
      const s = slice(`rgb(${c})`);
      s.style.transform = `translateZ(${-i * 1.5}px)`;
      q.insertBefore(s, face);
    }
    if (calm) return;
    const id = 'sp-shine' + n, shine = slice(`url(#${id})`);
    const g = document.createElementNS(NS, 'linearGradient');
    g.id = id;
    for (const [k, v] of Object.entries({ x1: -1.2, y1: 0, x2: -.5, y2: .5 })) g.setAttribute(k, v);
    g.innerHTML = '<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>'
      + '<animate attributeName="x1" from="-1.2" to="1.3" begin="1.35s" dur=".75s" fill="freeze"/><animate attributeName="x2" from="-.5" to="2" begin="1.35s" dur=".75s" fill="freeze"/>';
    const defs = document.createElementNS(NS, 'defs'); defs.append(g); shine.prepend(defs);
    shine.style.transform = 'translateZ(.8px)';
    q.append(shine);
  });
  if (calm) return;

  /* ----- le ciel ----- */
  const canvas = root.querySelector('.sp-sky'), x = canvas.getContext('2d');
  if (!x) return;
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); x.scale(dpr, dpr);
  const box = root.querySelector('.sp-mark').getBoundingClientRect();
  const cx = box.left + box.width / 2 || W / 2, cy = box.top + box.height / 2 || H / 2 - 54;
  root.style.setProperty('--cy', cy + 'px'); // l'éclair et le trait de lumière partent du logo
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = v => Math.max(0, Math.min(1, v));
  const IVORY = '246,241,231', GOLD = '255,200,122', BLUE = '140,166,255';

  const star = (z = rnd(.06, 1)) => ({ x: rnd(-1, 1) * W, y: rnd(-1, 1) * H, z, c: Math.random() < .2 ? GOLD : Math.random() < .25 ? BLUE : IVORY });
  const stars = Array.from({ length: Math.min(260, Math.round(W * H / 1700)) }, () => star());
  const HELLO = ['Bonjour', 'Hello', 'こんにちは', 'Hola', 'שלום', 'مرحبا', '안녕하세요', 'Olá', 'Ciao', 'Привет', 'नमस्ते', '你好', 'Merhaba', 'Hallo', 'สวัสดี', 'Γεια σου', 'Xin chào', 'Salut', 'Hej', 'Aloha'];
  const words = HELLO.map((w, i) => {
    const a = i / HELLO.length * Math.PI * 2 * 3 + rnd(-.3, .3);
    return { w, x: Math.cos(a) * rnd(.34, .62) * W, y: Math.sin(a) * rnd(.24, .52) * H, z: .62 + (i % 10) * .15 + rnd(0, .12), c: i % 3 ? IVORY : GOLD };
  });
  const sparks = [];
  let hit = false;
  const HIT = .9; // le choc, en secondes (voir css : spq1 et spq2)

  const start = performance.now();
  let last = start;
  function frame(now) {
    if (over) return;
    const t = Math.max(0, (now - start) / 1000), dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    x.clearRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    const out = clamp((t - 2.3) / .5); // la traversée finale : tout accélère
    const speed = (t < HIT ? .75 - t * .55 : .14) + out * out * 3.2;

    // les étoiles, en traits : plus on va vite, plus ils sont longs
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.z -= dt * speed;
      if (s.z < .05) { stars[i] = star(1); continue; }
      const k = .24 / s.z, k0 = .24 / (s.z + speed * .075 + .004);
      x.strokeStyle = `rgba(${s.c},${clamp((1 - s.z) * 1.1)})`;
      x.lineWidth = Math.max(.7, 2.3 * (1 - s.z));
      x.beginPath(); x.moveTo(cx + s.x * k0, cy + s.y * k0); x.lineTo(cx + s.x * k, cy + s.y * k); x.stroke();
    }

    // les « bonjour » du monde, qui arrivent de loin et nous frôlent
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const w of words) {
      w.z -= dt * (.52 + out * 2.6);
      if (w.z < .24 || w.z > 1.75) continue;
      const k = .62 / w.z, alpha = clamp((w.z - .24) * 3.2) * clamp((1.75 - w.z) * 1.8) * (t > HIT ? .5 : .85);
      x.font = `${Math.round(6 + 15 * k)}px "Instrument Serif", Georgia, serif`;
      x.fillStyle = `rgba(${w.c},${alpha})`;
      x.fillText(w.w, cx + w.x * k, cy + w.y * k);
    }

    // les traînées des deux guillemets pendant qu'ils foncent l'un vers l'autre
    if (t < HIT + .15) {
      const u = clamp((t - .12) / (HIT - .12)), fade = t > HIT ? clamp(1 - (t - HIT) / .15) : 1;
      for (const [sx, sy, c, side] of [[-.12 * W, cy - .42 * H, IVORY, 1], [1.12 * W, cy + .46 * H, GOLD, -1]]) {
        for (let j = 0; j < 22; j++) {
          const v = clamp(u - j * .018), e = v * v * v;
          const px = sx + (cx - sx) * e + side * Math.sin(e * Math.PI) * W * .2, py = sy + (cy - sy) * e - side * Math.sin(e * Math.PI) * 30;
          x.fillStyle = `rgba(${c},${(1 - j / 22) * .2 * u * fade})`;
          x.beginPath(); x.arc(px, py, (22 - j) * .85, 0, Math.PI * 2); x.fill();
        }
      }
    }

    // le choc
    if (!hit && t >= HIT) {
      hit = true;
      for (let i = 0; i < 170; i++) {
        const a = rnd(0, Math.PI * 2), v = 140 + Math.random() ** 2 * 1150;
        sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, life: rnd(.4, 1.25), w: rnd(.8, 2.8), c: Math.random() < .62 ? GOLD : IVORY });
      }
    }
    if (hit) {
      const age = t - HIT;
      // un halo qui reste derrière le logo
      const r = 190 + age * 40, halo = x.createRadialGradient(cx, cy, 0, cx, cy, r), a = (.16 + .3 * Math.exp(-age * 3)) * (1 - out);
      halo.addColorStop(0, `rgba(${GOLD},${a})`); halo.addColorStop(.45, `rgba(${BLUE},${a * .35})`); halo.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = halo; x.fillRect(cx - r, cy - r, r * 2, r * 2);
      // les ondes de choc, penchées pour la profondeur
      for (const [delay, grow, width, tilt] of [[0, 820, 5, -.28], [.09, 600, 2.5, .22], [.2, 430, 1.5, -.1]]) {
        const u = (age - delay) / .85;
        if (u <= 0 || u >= 1) continue;
        const rr = grow * (1 - (1 - u) ** 3);
        x.strokeStyle = `rgba(255,220,168,${(1 - u) * .8})`; x.lineWidth = width * (1 - u) + .4;
        x.beginPath(); x.ellipse(cx, cy, rr, rr * .38, tilt, 0, Math.PI * 2); x.stroke();
      }
      for (const p of sparks) {
        if (p.life <= 0) continue;
        p.life -= dt;
        const drag = Math.pow(.07, dt);
        p.vx *= drag; p.vy = p.vy * drag + 130 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        x.strokeStyle = `rgba(${p.c},${clamp(p.life * 1.7)})`; x.lineWidth = p.w;
        x.beginPath(); x.moveTo(p.x - p.vx * .022, p.y - p.vy * .022); x.lineTo(p.x, p.y); x.stroke();
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
