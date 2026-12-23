// =====================================================================
//  Puschel – das Spiel
//  Puschel.erstelleSpiel(canvas, level) startet ein Level auf einer
//  Zeichenfläche. Physik, Steuerung und Puschels Animationen stehen hier.
// =====================================================================
window.Puschel = window.Puschel || {};
(function (Pu) {
'use strict';
const WELT = Pu.WELT, ELEMENTE = Pu.ELEMENTE, rr = Pu.rr;

// ---------- Bilder (einmal laden, für alle Spiele) ----------
function bild(src) { const i = new Image(); i.src = src; return i; }
const BILDER = Pu.BILDER = {
  seite: bild('bilder/puschel_seite.webp'),
  seiteBlinzeln: bild('bilder/puschel_seite_blinzeln.webp'),
  feuer: bild('bilder/feuer_vorn.webp'),
  feuerBlinzeln: bild('bilder/feuer_vorn_blinzeln.webp'),
  feuerSeite: bild('bilder/feuer_seite.webp'),
  feuerSeiteBlinzeln: bild('bilder/feuer_seite_blinzeln.webp'),
  vorn: bild('bilder/puschel_vorn.webp'),
  vornBlinzeln: bild('bilder/puschel_vorn_blinzeln.webp'),
};
// Puschel-Bilder in passender Größe vorbereiten: Ein stark verkleinertes Fellbild flimmert
// sonst bei jeder kleinen Größenänderung (z. B. beim Atmen im Stand).
const scharfCache = new Map();
function scharf(img, breite) {               // breite = gewünschte Breite in Bildschirmpixeln
  if (!img.complete || !img.naturalWidth) return img;
  const w = Math.max(8, Math.round(breite));
  if (w >= img.naturalWidth * 0.8) return img;
  const key = img.src + '|' + w;
  let c = scharfCache.get(key); if (c) return c;
  let quelle = img, sw = img.naturalWidth, sh = img.naturalHeight;
  const neu = (bw, bh) => { const t = document.createElement('canvas'); t.width = bw; t.height = bh; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(quelle, 0, 0, bw, bh); return t; };
  while (sw / 2 >= w) { quelle = neu(Math.round(sw / 2), Math.round(sh / 2)); sw = quelle.width; sh = quelle.height; }   // in Halbschritten verkleinern
  c = neu(w, Math.max(1, Math.round(sh * w / sw)));
  if (scharfCache.size > 60) scharfCache.clear();
  scharfCache.set(key, c); return c;
}
const IMG_W = 233, IMG_H = 256, DRAW_H = 92, DS = DRAW_H / IMG_H;               // Seitenansicht
const FRONT_W = 320 * 0.29, FRONT_H = 310 * 0.3027, FRONT_FEET = 302 * 0.3027 - 1; // Vorderansicht
const FEUER_W = 319 * 0.29, FEUER_H = 354 * 0.3027, FEUER_FEET = 351 * 0.3027 - 1;   // Feuer-Puschel vorn (gleicher Maßstab)
const FS_W = 221, FS_H = 288, FS_FUSS = 285, FS_DS = 0.375;                           // Feuer-Puschel Seite (Bildpixel, Maßstab)

// ---------- Spielgefühl: diese Werte bestimmen, wie sich Puschel anfühlt ----------
const GRAV = 2300, JUMP_V = 930, RUN = 300, CLIMB = 190;
const ACC = 2000,       // Beschleunigen am Boden
      FRICT = 1500,     // Ausrollen am Boden (kurzes Nachrutschen)
      TURN_BOOST = 1.7, // am Boden beim Umdrehen kräftiger bremsen
      AIR_ACC = 1100,   // Lenken in der Luft (Kehrtwende ca. 0,5 s)
      AIR_DRAG = 140,   // Luftwiderstand ohne Eingabe (Schwung bleibt fast erhalten)
      OVER_DRAG = 380;  // Bremsen über Laufgeschwindigkeit (z. B. nach Wandsprung)
const WALL_MIN_H = 60;  // ab dieser Höhe kann Puschel an einer Seite kleben
const STUFE_MAX = 200;   // bis zu dieser Höhe steigt Puschel einfach eine Stufe hinunter

// ---------- Ton (im Code erzeugt) ----------
let ac = null;
function beep(f1, f2, dur, type = 'sine', vol = 0.15) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch (_) {}
}
Pu.beep = beep;

// =====================================================================
Pu.erstelleSpiel = function (cv, levelDaten, optionen) {
  optionen = optionen || {};
  const ctx = cv.getContext('2d');
  const level = Pu.levelVorbereiten(levelDaten) || Pu.leeresLevel();
  const WORLD_W = level.breite, WORLD_H = level.hoehe;
  const WINTER = Pu.istWinter(level.hintergrund);   // Winterwelt: Mütze, Schneefall, Spuren im Schnee
  const wie = e => Pu.wie(e);

  // ---------- Level aus Bausteinen aufbauen ----------
  const solids = [], hinten = [], gelaende = [], vorn = [], stars = [], rueckpunkte = [], zonen = [], mover = [], stationen = [], gegner = [], pilze = [];
  let zeit = 0;   // Spielzeit für bewegliche Plattformen
  let start = null, zielEl = null;
  for (const e of level.elemente) {
    const d = ELEMENTE[e.typ]; if (!d || d.geplant) continue;
    if (e.typ === 'start') { start = e; continue; }
    if (Pu.GEGNER[e.typ]) {                                          // Gegner bekommen ihren eigenen Zustand
      const dir = e.richtung === 1 ? 1 : -1;
      gegner.push({ e, typ: e.typ, G: Pu.GEGNER[e.typ], x: e.x, y: e.y, x0: e.x, y0: e.y, dir, wende: dir, wendeStart: dir, wendeT: 1, hop: 0, vy: 0, vx: 0, phase: Math.random() * 6, lauf: 1, tot: 0, weg: false, dreh: 0 });
      continue;
    }
    if (d.fest) {
      const r = d.rechteck(e, WORLD_H); r.kletterbar = d.kletterbar; r.brennbar = !!d.brennbar; r.el = e; r.durch = !!(d.durchMoeglich && e.durch); solids.push(r);   // durch: von unten durchspringbar
      r.kiste = wie(e) === 'holz'; r.eis = !!d.eis; r.rutschig = !!d.rutschig; r.schnee = !!d.schnee;
      if (e.bewegung && e.bewegung !== 'keine' && e.strecke) { r.x0 = r.x; r.y0 = r.y; r.vx = 0; r.vy = 0; mover.push(r); }
    }
    if (e.typ === 'todeszone') zonen.push(e);
    if (e.typ === 'station_feuer') { stationen.push(e); e._auf = 0; continue; }
    if (e.typ === 'stern') { stars.push({ x: e.x, y: e.y, got: false, pop: 0 }); continue; }
    if (wie(e) === 'holz' && e.inhalt === 'stern') stars.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, got: false, pop: 0, versteckt: true, kiste: e });   // zählt mit, ist aber noch in der Kiste
    if (e.typ === 'rueckpunkt') rueckpunkte.push(e);
    if (e.typ === 'ziel') zielEl = e;
    if (wie(e) === 'sprungpilz') {                                    // fest: von der Seite kommt man nicht durch, von oben federt er
      pilze.push(e);
      const W = Pu.PILZ.breite, top = e.y - W * 0.86;
      solids.push({ x: e.x - W / 2 + 6, y: top, w: W - 12, h: e.y - top, kletterbar: false, pilz: e, el: e });
    }
    (d.ebene === 'hinten' ? hinten : d.ebene === 'vorn' ? vorn : gelaende).push(e);
  }
  gelaende.sort((a, b) => (wie(b) === 'boden') - (wie(a) === 'boden'));   // Boden zuerst: Kisten, Wände usw. stehen vor dem Gras
  if (!start) start = { x: 200, y: WORLD_H - 200 };
  // Fester Levelrand ringsum: undurchdringlich und nicht kletterbar
  const R = 400;
  solids.push({ x: -R, y: -R, w: R, h: WORLD_H + 2 * R, kletterbar: false, rand: true });            // links
  solids.push({ x: WORLD_W, y: -R, w: R, h: WORLD_H + 2 * R, kletterbar: false, rand: true });      // rechts
  solids.push({ x: -R, y: -R, w: WORLD_W + 2 * R, h: R, kletterbar: false, rand: true });           // oben
  solids.push({ x: -R, y: WORLD_H, w: WORLD_W + 2 * R, h: R, kletterbar: false, rand: true });      // unten
  const clouds = Array.from({ length: Math.ceil(WORLD_W / 470) }, (_, i) => ({ x: i * 520 + 80, y: 50 + (i * 53) % 110, s: 0.7 + (i % 3) * 0.25 }));

  // ---------- Ansicht ----------
  const VIEW_H = WELT.hoehe;
  let VIEW_W = 960, scale = 1, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    scale = h / VIEW_H; VIEW_W = Math.max(480, w / scale);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    layoutButtons();
  }

  // ---------- Spieler ----------
  const P = {
    x: start.x, y: start.y, vx: 0, vy: 0, w: 62, h: 66,   // x,y = Mitte unten
    state: 'normal',                                      // normal | wall | mantle
    onGround: false, coyote: 0, buffer: 0, face: 1,
    sx: 1, sy: 1, vsx: 0, vsy: 0, ang: 0, tilt: 0,
    viewS: 0, vview: 0, viewT: 0, lastSign: 1, idleT: 1,  // Blickrichtung: -1 links, 0 vorn, 1 rechts
    skew: 0, vskew: 0, phase: 0, walkAmt: 0, footAir: 0,
    blink: 0, nextBlink: 2,
    wall: null, side: 0, press: 0, lastWall: null, stickBlock: 0, ctrlLock: 0,
    mantle: null, climbing: 0, hint: 0, hintShown: false,
    spawnX: start.x, spawnY: start.y,
    form: 'normal', wandel: 0,                            // Form: 'normal' oder 'feuer'; wandel = Verwandlungsblitz
  };
  let score = 0;
  let punkte = 0, punktePop = 0;          // Punkte für besiegte Gegner
  const punktTexte = [];                 // schwebende „+50“
  let ende = null;                       // Schlussbild: { t, gezaehlt, zeiten[], naechster, fertig }
  const konfetti = [], flieger = [];     // Konfetti an der Zielfahne; eingesammelte Sterne fliegen zur Anzeige
  let hudPop = 0;                        // Anzeige oben links hüpft, wenn ein Stern ankommt
  let endeKnoepfe = [];
  const angekommen = () => score - flieger.length;
  function jingle(noten, abstand, typ) { noten.forEach((f, i) => setTimeout(() => beep(f, f * 1.01, 0.22, typ || 'triangle', 0.09), i * abstand)); }

  // ---------- Eingabe ----------
  const keys = {};
  let jumpPressed = false, usedKeyboard = false, hasFocus = document.hasFocus();
  const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
                Space: 'jump', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down' };   // S ist fürs Verwandeln reserviert
  const keyName = e => MAP[e.code] || (e.key === ' ' || e.key === 'Spacebar' ? 'jump' : MAP[e.key]);
  const onKeyDown = e => {
    if (ende) {                                                 // Schlussbild: Enter (oder Leertaste) = nochmal
      if (ende.fertig && !e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && ende.t - ende.fertigT > 0.6))) { e.preventDefault(); endeAktion(optionen.weiter ? 'weiter' : 'nochmal'); }
      return;
    }
    if (e.code === 'KeyS' && !e.repeat && !e.ctrlKey && !e.metaKey) { e.preventDefault(); feuerAus(); return; }   // nur Feuer -> normal
    const k = keyName(e); if (!k) return;
    e.preventDefault();
    if (k === 'jump' && !keys.jump) jumpPressed = true;
    if (k === 'up' && !keys.up && P.state !== 'wall') jumpPressed = true;   // ↑ springt, an der Wand klettert es
    keys[k] = true; usedKeyboard = true;
  };
  const onKeyUp = e => { const k = keyName(e); if (k) { keys[k] = false; e.preventDefault(); } };
  const onBlur = () => { for (const k in keys) keys[k] = false; hasFocus = false; };
  const onFocus = () => { hasFocus = true; };
  let showTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);

  const buttons = { left: {}, right: {}, jump: {} };
  function layoutButtons() {
    buttons.left = { x: 90, y: VIEW_H - 80, r: 58 };
    buttons.right = { x: 230, y: VIEW_H - 80, r: 58 };
    buttons.jump = { x: VIEW_W - 100, y: VIEW_H - 85, r: 68 };
    buttons.aus = { x: VIEW_W - 96, y: VIEW_H - 215, r: 40 };     // Tropfen: Feuer aus (nur als Feuer-Puschel)
  }
  const pointers = new Map();
  const btnAt = (px, py) => { for (const k in buttons) { if (k === 'aus' && P.form !== 'feuer') continue; const b = buttons[k]; if (Math.hypot(px - b.x, py - b.y) < b.r * 1.25) return k; } return null; };
  const toView = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
  const onPDown = e => {
    if (ende) {                                                 // Schlussbild: Knöpfe antippen
      e.preventDefault(); const [x, y] = toView(e);
      const k = endeKnoepfe.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (k) endeAktion(k.was);
      return;
    }
    if (e.pointerType === 'touch') showTouch = true;
    e.preventDefault(); try { cv.focus({ preventScroll: true }); } catch (_) {}
    const [x, y] = toView(e); const b = btnAt(x, y);
    pointers.set(e.pointerId, b); if (b === 'jump') jumpPressed = true; if (b === 'aus') feuerAus();
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  };
  const onPMove = e => {
    if (!pointers.has(e.pointerId)) return;
    const [x, y] = toView(e); const b = btnAt(x, y);
    if (b !== pointers.get(e.pointerId)) { pointers.set(e.pointerId, b); if (b === 'jump') jumpPressed = true; }
  };
  const onPUp = e => pointers.delete(e.pointerId);
  const held = k => [...pointers.values()].includes(k);

  // ---------- Fellflocken ----------
  const parts = [];
  function puff(x, y, n, dir, spread = 1) {
    for (let i = 0; i < n; i++) parts.push({
      x: x + (Math.random() - 0.5) * 16 * spread, y: y + (Math.random() - 0.5) * 30 * spread,
      vx: dir * (40 + Math.random() * 110) + (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 110,
      t: 0, life: 0.45 + Math.random() * 0.4, r: 2.5 + Math.random() * 4, feuer: P.form === 'feuer' });
  }
  // Funken des Feuer-Puschels: steigen auf, flackern, verglühen
  const funken = [];
  function funke(x, y, vx, vy, gross) {
    funken.push({ x, y, vx, vy, t: 0, life: 0.5 + Math.random() * 0.7, r: (gross ? 3 : 1.6) + Math.random() * 2.2, ph: Math.random() * 6 });
  }
  // ---------- Feuer: Flammenstoß, Brennen, Rauch ----------
  const brennend = [], rauch = [];
  let stossRing = null;
  const BRENNDAUER = 1.25;   // Sekunden, bis eine Holzkiste abgebrannt ist
  function flammenstossEffekt() {
    const fx = P.x, fy = P.y - 6;
    for (let i = 0; i < 20; i++) funke(fx + (Math.random() - 0.5) * 36, fy, (Math.random() - 0.5) * 260, 140 + Math.random() * 220, true);
    stossRing = { x: fx, y: fy, t: 0 };
    beep(160, 620, 0.22, 'sawtooth', 0.07); setTimeout(() => beep(520, 1100, 0.12, 'triangle', 0.05), 60);
  }
  function entzuenden(s) {
    if (s.brand !== undefined) return;
    s.brand = 0; s.el._brand = 0.001; brennend.push(s);
    for (let i = 0; i < 10; i++) funke(s.x + Math.random() * s.w, s.y + Math.random() * s.h * 0.5, (Math.random() - 0.5) * 120, -60 - Math.random() * 120, true);
    beep(90, 260, 0.3, 'sawtooth', 0.05);
  }
  function rauchwolke(s) {
    const n = Math.min(22, 6 + Math.round(s.w * s.h / 1200));
    for (let i = 0; i < n; i++) rauch.push({ x: s.x + Math.random() * s.w, y: s.y + Math.random() * s.h, vx: (Math.random() - 0.5) * 30,
      vy: -25 - Math.random() * 45, t: 0, life: 1.1 + Math.random() * 0.9, r: 14 + Math.random() * 14 });
    for (let i = 0; i < Math.min(18, 6 + Math.round(s.w / 12)); i++)        // Aschestücke fallen herunter
      parts.push({ x: s.x + Math.random() * s.w, y: s.y + Math.random() * s.h, vx: (Math.random() - 0.5) * 70, vy: -40 - Math.random() * 60,
        t: 0, life: 0.6 + Math.random() * 0.5, r: 2 + Math.random() * 3, asche: true });
    for (let i = 0; i < 6; i++) funke(s.x + Math.random() * s.w, s.y + s.h * 0.7, (Math.random() - 0.5) * 80, -40 - Math.random() * 60, false);
  }
  function feuerUpdate(dt) {
    for (const st of stationen) {
      const nah = Math.abs(P.x - st.x) < 200 && Math.abs(P.y - st.y) < 160;
      const ziel = P.nest && P.nest.e === st ? 1 : nah ? 0.45 : 0;
      st._auf += (ziel - st._auf) * Math.min(1, dt * 4);
      if (P.form === 'normal' && P.state === 'normal' && P.vy >= 0 && Math.abs(P.x - st.x) < 58 && P.y > st.y - 50 && P.y < st.y + 8) starteNest(st);
    }
    if (P.form === 'feuer') {                                  // Holz in Reichweite fängt Feuer
      const nah = { x: P.x - P.w / 2 - 4, y: P.y - P.h - 4, w: P.w + 8, h: P.h + 8 };
      for (const s of solids) if (s.brennbar && s.brand === undefined && overlaps(nah, s)) entzuenden(s);
    }
    for (let i = brennend.length - 1; i >= 0; i--) {
      const s = brennend[i];
      s.brand += dt / BRENNDAUER; s.el._brand = Math.min(1, s.brand);
      if (!s.weiter && s.brand > 0.3) {                         // Feuer springt auf Holz daneben über
        s.weiter = true;
        const um = { x: s.x - 6, y: s.y - 6, w: s.w + 12, h: s.h + 12 };
        for (const o of solids) if (o !== s && o.brennbar && o.brand === undefined && overlaps(um, o)) entzuenden(o);
      }
      if (Math.random() < dt * (6 + s.w / 18)) funke(s.x + Math.random() * s.w, s.y + 2, (Math.random() - 0.5) * 40, -70 - Math.random() * 90, false);
      if (s.brand >= 1) {                                       // abgebrannt: weg damit
        const k = solids.indexOf(s); if (k >= 0) solids.splice(k, 1);
        brennend.splice(i, 1); s.el._weg = true; s.weg = true; rauchwolke(s); kisteLeeren(s, false);
        if (P.boden === s) { P.onGround = false; P.boden = null; }
        beep(220, 70, 0.35, 'sine', 0.07);
      }
    }
    for (let i = rauch.length - 1; i >= 0; i--) { const r = rauch[i];
      r.t += dt; r.x += r.vx * dt; r.y += r.vy * dt; r.vy *= Math.pow(0.6, dt); r.r += 22 * dt;
      if (r.t > r.life) rauch.splice(i, 1); }
    if (stossRing) { stossRing.t += dt; if (stossRing.t > 0.35) stossRing = null; }
  }

  // ---------- Holzkiste: von unten zerbrechen, Inhalt kommt heraus ----------
  const splitter = [], glitzer = [];
  function kisteZerbrechen(s) {
    const k = solids.indexOf(s); if (k >= 0) solids.splice(k, 1);
    const b = brennend.indexOf(s); if (b >= 0) brennend.splice(b, 1);
    s.weg = true; s.el._weg = true;
    const n = Math.min(26, 8 + Math.round(s.w * s.h / 500));
    for (let i = 0; i < n; i++) {                              // Bretterstücke fliegen nach oben und zur Seite
      const x = s.x + Math.random() * s.w, y = s.y + Math.random() * s.h, aussen = (x - (s.x + s.w / 2)) / (s.w / 2 + 1);
      splitter.push({ x, y, vx: aussen * 160 + (Math.random() - 0.5) * 120, vy: -260 - Math.random() * 260, t: 0, life: 0.9 + Math.random() * 0.5,
        w: 10 + Math.random() * 16, h: 5 + Math.random() * 5, dreh: Math.random() * 6, vd: (Math.random() - 0.5) * 16, hell: Math.random() < 0.5, eis: s.eis });
    }
    puff(s.x + s.w / 2, s.y + s.h / 2, 6, 0, 0.7);
    if (s.eis) { beep(2400, 1200, 0.12, 'triangle', 0.07); setTimeout(() => beep(1800, 900, 0.1, 'triangle', 0.05), 50); setTimeout(() => beep(2600, 1500, 0.08, 'sine', 0.04), 110); }   // Eis klirrt
    else { beep(260, 90, 0.16, 'sawtooth', 0.08); setTimeout(() => beep(180, 60, 0.12, 'square', 0.05), 40); }
    for (const g of gegner) {                                   // wer oben draufstand, purzelt herunter
      if (g.tot || g.weg || !g.G.laeufer) continue;
      if (Math.abs(g.y - s.y) < 4 && g.x + g.G.hit[0] / 2 > s.x && g.x - g.G.hit[0] / 2 < s.x + s.w) gegnerBesiegt(g, -520);
    }
    kisteLeeren(s, true);
  }
  function kisteLeeren(s, vonUnten) {
    const e = s.el, cx = s.x + s.w / 2;
    if (e.inhalt === 'stern') {
      const st = stars.find(t => t.kiste === e && t.versteckt); if (!st) return;
      st.versteckt = false; st.raus = 0; st.x = cx;
      st.vonY = s.y + s.h / 2; st.y = vonUnten ? s.y + s.h + 34 : s.y + s.h - 45;   // fällt unten heraus bzw. bleibt in der Asche liegen
      beep(700, 1400, 0.14, 'triangle', 0.06);
    } else if (e.inhalt === 'punkte') {
      punkte += 50; punktePop = 1;
      punktTexte.push({ x: cx, y: s.y + 10, t: 0, text: '+50' });
      for (let i = 0; i < 16; i++) {
        const w = Math.random() * Math.PI * 2, v = 80 + Math.random() * 170;
        glitzer.push({ x: cx + (Math.random() - 0.5) * s.w * 0.5, y: s.y + s.h / 2, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 160, t: 0, life: 0.7 + Math.random() * 0.5, r: 4 + Math.random() * 5, ph: Math.random() * 6 });
      }
      jingle([988, 1319, 1760], 60, 'square');
    }
  }
  function kistenUpdate(dt) {
    for (let i = splitter.length - 1; i >= 0; i--) { const p = splitter[i];
      p.t += dt; p.vy += GRAV * 0.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.dreh += p.vd * dt;
      if (p.t > p.life) splitter.splice(i, 1); }
    for (let i = glitzer.length - 1; i >= 0; i--) { const g = glitzer[i];
      g.t += dt; g.vy += 300 * dt; g.vx *= Math.pow(0.15, dt); g.x += g.vx * dt; g.y += g.vy * dt;
      if (g.t > g.life) glitzer.splice(i, 1); }
    for (const st of stars) if (st.raus !== undefined && st.raus < 1) st.raus = Math.min(1, st.raus + dt / 0.35);
  }
  function zeichneKistenReste() {
    splitter.forEach(p => {
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 4)); ctx.translate(p.x, p.y); ctx.rotate(p.dreh);
      if (p.eis) {                                             // Eissplitter: spitze, helle Scherben
        ctx.fillStyle = p.hell ? 'rgba(235,250,255,0.95)' : 'rgba(170,220,245,0.9)'; ctx.strokeStyle = 'rgba(80,140,185,0.8)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-p.w / 2, p.h / 2); ctx.lineTo(0, -p.h * 0.9); ctx.lineTo(p.w / 2, p.h / 2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); return;
      }
      ctx.fillStyle = p.hell ? '#d7a05e' : '#a8713c'; ctx.strokeStyle = '#6e4625'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.fill(); ctx.stroke(); ctx.restore();
    });
    glitzer.forEach(g => {
      const k = 1 - g.t / g.life, r = g.r * (0.6 + 0.4 * Math.sin(g.t * 22 + g.ph));
      ctx.save(); ctx.globalAlpha = Math.max(0, k); ctx.translate(g.x, g.y); ctx.fillStyle = k > 0.5 ? '#fff3a8' : '#ffc93c';
      ctx.beginPath(); ctx.moveTo(0, -r * 1.6); ctx.quadraticCurveTo(0, 0, r * 1.6, 0); ctx.quadraticCurveTo(0, 0, 0, r * 1.6); ctx.quadraticCurveTo(0, 0, -r * 1.6, 0); ctx.quadraticCurveTo(0, 0, 0, -r * 1.6); ctx.fill();
      ctx.restore();
    });
  }

  // ---------- Winter: Schneefall, aufgewirbelter Schnee, Spuren ----------
  const flocken = [], schneeTeile = [], spuren = [];
  let wind = 0, boe = 0, boeT = 4, spurWeg = 0, spurSeite = 1;
  if (WINTER) for (let i = 0; i < 120; i++) {
    const z = 0.25 + Math.random() * 0.85;                    // z < 0,6: weit hinten, sonst vorn bei Puschel
    flocken.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, z, vx: 0, ph: Math.random() * 6, r: 1 + z * 2.4 });
  }
  function schneeWolke(x, y, n, dir) {
    for (let i = 0; i < n; i++) schneeTeile.push({ x: x + (Math.random() - 0.5) * 30, y: y - 4 - Math.random() * 8,
      vx: (dir || 0) * (30 + Math.random() * 90) + (Math.random() - 0.5) * 130, vy: -60 - Math.random() * 170,
      t: 0, life: 0.5 + Math.random() * 0.6, r: 2 + Math.random() * 3.5 });
  }
  function winterUpdate(dt) {
    if (!WINTER) return;
    // Wind: sanftes Schwanken, ab und zu eine Böe
    boeT -= dt; if (boeT <= 0) { boe = (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 60); boeT = 6 + Math.random() * 8; }
    boe *= Math.pow(0.35, dt); wind = Math.sin(zeit * 0.4) * 18 + boe;
    const px = P.x - camX, py = P.y - P.h / 2 - camY;          // Puschel auf dem Bildschirm
    for (const f of flocken) {
      f.ph += dt * (1 + f.z);
      if (f.z > 0.6) {                                          // vorne: Puschel wirbelt die Flocken weg
        const dx = f.x - px, dy = f.y - py, d2 = dx * dx + dy * dy;
        if (d2 < 75 * 75) { const d = Math.sqrt(d2) + 1, k = (1 - d / 75) * 900 * dt; f.vx += dx / d * k + P.vx * 0.9 * dt * 6 * (1 - d / 75); f.y += dy / d * k * dt * 2; }
      }
      f.vx *= Math.pow(0.25, dt);
      f.x += (wind * f.z + f.vx + Math.sin(f.ph) * 10 * f.z) * dt;
      f.y += (18 + 38 * f.z) * dt;
      if (f.y > VIEW_H + 6) { f.y = -6; f.x = Math.random() * VIEW_W; f.vx = 0; }
      if (f.x < -10) f.x += VIEW_W + 20; else if (f.x > VIEW_W + 10) f.x -= VIEW_W + 20;
    }
    // Schnee aufwirbeln beim Laufen, Spuren hinterlassen
    const imSchnee = P.onGround && P.boden && P.boden.schnee && (P.state === 'normal' || P.state === 'ziel');
    if (imSchnee && Math.abs(P.vx) > 110 && Math.random() < Math.abs(P.vx) / RUN * 26 * dt)
      schneeWolke(P.x - Math.sign(P.vx) * 22, P.y, 1, -Math.sign(P.vx) * 0.6);
    if (imSchnee && Math.abs(P.vx) > 20) {
      spurWeg += Math.abs(P.vx) * dt;
      if (spurWeg > 30) { spurWeg = 0; spurSeite = -spurSeite; spuren.push({ x: P.x + spurSeite * 7, y: P.boden.y, t: 0, b: P.boden }); if (spuren.length > 70) spuren.shift(); }
    }
    for (let i = spuren.length - 1; i >= 0; i--) { const s = spuren[i]; s.t += dt; if (s.t > 7 || s.b.weg) spuren.splice(i, 1); }
    for (let i = schneeTeile.length - 1; i >= 0; i--) { const p = schneeTeile[i];
      p.t += dt; p.vy += 420 * dt; p.vx *= Math.pow(0.2, dt); p.x += (p.vx + wind * 0.5) * dt; p.y += p.vy * dt;
      if (p.t > p.life) schneeTeile.splice(i, 1); }
  }
  function zeichneFlocken(vorne) {
    if (!WINTER) return;
    ctx.save(); ctx.fillStyle = '#ffffff';
    for (const f of flocken) {
      if ((f.z > 0.6) !== vorne) continue;
      ctx.globalAlpha = vorne ? 0.9 : 0.45 + 0.4 * f.z;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function zeichneSchneeImWeltbild() {
    if (!WINTER) return;
    for (const s of spuren) {                                   // Fußspuren im Schnee verblassen langsam
      const a = Math.min(1, s.t * 6) * Math.max(0, 1 - s.t / 7);
      ctx.fillStyle = `rgba(120,150,190,${0.45 * a})`; ctx.beginPath(); ctx.ellipse(s.x, s.b.y + 1 + (s.b.vy !== undefined ? 0 : 0), 8, 3, 0, 0, 7); ctx.fill();
    }
  }
  function zeichneSchneeTeile() {
    for (const p of schneeTeile) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(140,170,205,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function feuerAus() { if (P.form === 'feuer' && P.state !== 'nest') verwandeln('normal'); }
  // Feuer-Nest: hineinhüpfen, hinsetzen, Feuer fangen, heraushüpfen
  function starteNest(st) {
    P.state = 'nest'; P.nest = { e: st, t: 0, ax: P.x, ay: P.y }; P.vx = 0; P.vy = 0; P.onGround = false; P.face = 1;
    beep(500, 760, 0.12, 'triangle', 0.06);
  }
  function updateNest(dt) {
    const n = P.nest, st = n.e, sitzY = st.y - ((Pu.NEST && Pu.NEST.sitz) || 8);
    n.t += dt;
    if (n.t < 0.3) {                                         // hineinhüpfen
      const t = n.t / 0.3, e = t * t * (3 - 2 * t);
      P.x = n.ax + (st.x - n.ax) * e; P.y = n.ay + (sitzY - n.ay) * e - Math.sin(Math.PI * t) * 36;
    } else {
      P.x = st.x; P.y = sitzY;
      if (!n.sitzt) { n.sitzt = true; P.sx = 1.3; P.sy = 0.76; beep(200, 120, 0.1, 'sine', 0.08); }
      if (!n.verwandelt) {                                   // kuscheln: kleine Wackler, Funken werden mehr
        if (Math.random() < dt * 7) { P.sx = 1.1 + Math.random() * 0.08; P.sy = 0.92; }
        if (Math.random() < dt * (10 + n.t * 30)) funke(st.x + (Math.random() - 0.5) * 120, st.y - 20, (Math.random() - 0.5) * 50, -80 - Math.random() * 120, Math.random() < 0.3);
      }
    }
    if (n.t >= 1.1 && !n.verwandelt) { n.verwandelt = true; verwandeln('feuer'); }
    if (n.t >= 1.5) { P.state = 'normal'; P.nest = null; P.y = sitzY; P.vy = -560; P.onGround = false; P.sx = 0.8; P.sy = 1.2; }   // heraushüpfen
  }

  function verwandeln(ziel) {
    if (P.form === ziel) return;
    const nachFeuer = ziel === 'feuer';
    P.form = ziel; P.wandel = 1; P.flammenstoss = false;
    if (nachFeuer && !P.feuerHinweisGezeigt) { P.feuerHinweis = 6; P.feuerHinweisGezeigt = true; }
    if (nachFeuer && (P.state === 'wall' || P.state === 'kante' || P.state === 'mantle')) {   // Feuer kann nicht kleben: von der Wand lösen
      if (P.state === 'wall') detach(true);
      P.state = 'normal'; P.wall = null; P.mantle = null; P.onGround = false; P.vy = Math.min(P.vy, 0);
    }
    P.sx = 1.35; P.sy = 0.7;                                  // kurz zusammenstauchen
    const cx = P.x, cy = P.y - P.h / 2;
    if (nachFeuer) {
      for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 220; funke(cx, cy, Math.cos(a) * v, Math.sin(a) * v - 60, true); }
      beep(120, 520, 0.35, 'sawtooth', 0.07); setTimeout(() => beep(300, 900, 0.2, 'triangle', 0.06), 90);
    } else {                                                 // Feuer aus: Dampf und Fellflocken
      puff(cx - 20, cy, 8, -1, 1.2); puff(cx + 20, cy, 8, 1, 1.2);
      for (let i = 0; i < 10; i++) rauch.push({ x: cx + (Math.random() - 0.5) * 50, y: cy - 10 - Math.random() * 30, vx: (Math.random() - 0.5) * 30,
        vy: -40 - Math.random() * 50, t: 0, life: 0.7 + Math.random() * 0.5, r: 10 + Math.random() * 10, dampf: true });
      beep(900, 200, 0.4, 'sine', 0.06); beep(2400, 900, 0.3, 'sawtooth', 0.015);
    }
  }

  // ---------- Physik ----------
  const overlaps = (a, s) => a.x < s.x + s.w && a.x + a.w > s.x && a.y < s.y + s.h && a.y + a.h > s.y;
  const box = () => ({ x: P.x - P.w / 2, y: P.y - P.h, w: P.w, h: P.h });

  function attach(s, side, sanft) {
    P.state = 'wall'; P.wall = s; P.side = side; P.face = side;   // Blick nach oben
    P.vx = 0; P.vy = 0; P.press = 0; P.onGround = false; P.buffer = 0;
    P.x = side > 0 ? s.x - P.w / 2 : s.x + s.w + P.w / 2;
    if (sanft) { P.sx = 1.15; P.sy = 0.88; puff(side > 0 ? s.x : s.x + s.w, P.y - P.h / 2, 4, -side); beep(260, 150, 0.07, 'sine', 0.07); }
    else {
      P.sx = 1.38; P.sy = 0.66;                                   // platt an die Wand drücken
      puff(side > 0 ? s.x : s.x + s.w, P.y - P.h / 2, 9, -side);
      beep(300, 120, 0.09, 'sine', 0.12);
    }
    if (!P.hintShown) { P.hint = 5; P.hintShown = true; }
  }
  function detach(blockSame) { P.lastWall = P.wall; P.stickBlock = blockSame ? 0.22 : 0; P.state = 'normal'; P.wall = null; }
  // Kleine Stufe (Hügel, Mulde, Dach zur Gasse): direkt darunter liegt fester Boden – dann einfach hinuntersteigen statt um die Kante zu rollen
  function stufeDarunter(vb, richtung) {
    const x0 = richtung > 0 ? vb.x + vb.w : vb.x - P.w, x1 = x0 + P.w;
    return solids.some(s => s !== vb && !s.durch && s.x < x1 && s.x + s.w > x0 && s.y > vb.y && s.y - vb.y <= STUFE_MAX);
  }
  // Über eine Kante laufen: der weiße Puschel rollt um die Kante und klebt an der Seitenwand
  function umrunden(s, seite) {   // seite: -1 = Wand links von Puschel (rechte Kante), +1 = Wand rechts (linke Kante)
    P.state = 'kante'; P.side = seite; P.face = -seite;            // Blick nach unten
    P.kante = { t: 0, s, ax: P.x, ay: P.y, bx: seite < 0 ? s.x + s.w + P.w / 2 : s.x - P.w / 2, by: s.y + P.h / 2 + 8 };
    P.vx = 0; P.vy = 0; P.onGround = false; P.coyote = 0;
  }
  function updateKante(dt) {
    const k = P.kante; k.t += dt / 0.16;
    const t = Math.min(1, k.t), e = t * t * (3 - 2 * t);
    P.x = k.ax + (k.bx - k.ax) * e; P.y = k.ay + (k.by - k.ay) * e + Math.sin(Math.PI * t) * 6;
    if (t >= 1) { attach(k.s, P.side, true); P.face = -P.side; P.kante = null; }
  }

  function updateNormal(dt, left, right) {
    const jumpHeld = keys.jump || keys.up || held('jump');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    const air = !P.onGround;
    const glatt = !air && P.boden && P.boden.rutschig;       // Eis: langsam anlaufen, lange rutschen
    if (P.ctrlLock <= 0 && dir) {
      const turning = P.vx * dir < 0;
      const a = air ? AIR_ACC : glatt ? ACC * 0.28 : ACC * (turning ? TURN_BOOST : 1);
      if (P.vx * dir < RUN) P.vx = dir > 0 ? Math.min(RUN, P.vx + a * dt) : Math.max(-RUN, P.vx - a * dt);
      P.face = dir;
    } else if (P.ctrlLock <= 0) {
      const f = (air ? AIR_DRAG : glatt ? FRICT * 0.12 : FRICT) * dt;
      P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f;
    }
    if (Math.abs(P.vx) > RUN) {                       // Überschuss (Wandsprung) baut sich sanft ab
      const f = (air ? OVER_DRAG : FRICT) * dt;
      P.vx = Math.sign(P.vx) * Math.max(RUN, Math.abs(P.vx) - f);
    }
    P.durchT = (P.durchT || 0) - dt;
    if (P.buffer > 0 && P.onGround && P.boden && P.boden.durch && (keys.down)) {   // ↓ + Sprung: durch die Plattform nach unten fallen
      P.durchIgnore = P.boden; P.durchT = 0.25; P.buffer = 0; P.onGround = false; P.y += 2; P.vy = 120;
    }
    if (P.buffer > 0 && (P.onGround || P.coyote > 0)) {
      const b = P.boden || P.letzterBoden;
      P.vy = -JUMP_V; P.onGround = false; P.coyote = 0; P.buffer = 0;
      if (b && b.x0 !== undefined) { P.vx += b.vx * 0.9; P.vy += Math.min(0, b.vy) * 0.5; }   // Schwung der Plattform
      P.sx = 0.72; P.sy = 1.32; beep(320, 720, 0.18, 'triangle', 0.12);
    } else if (P.buffer > 0 && P.form === 'feuer' && !P.flammenstoss) {
      // Flammenstoß: der Feuer-Puschel springt in der Luft ein zweites Mal
      P.buffer = 0; P.flammenstoss = true;
      P.vy = -JUMP_V * 0.86;
      if (dir) P.vx = dir * Math.max(Math.abs(P.vx) * (P.vx * dir > 0 ? 1 : 0), RUN * 0.75);
      P.sx = 0.68; P.sy = 1.38;
      flammenstossEffekt();
    }
    if (P.vy >= 0) P.feder = false;
    if (!jumpHeld && P.vy < -300 && !P.feder) P.vy += GRAV * 1.6 * dt;   // kurz tippen = kleiner Sprung (nicht beim Pilz)
    P.vy += GRAV * dt; P.vy = Math.min(P.vy, 1300);

    let hit = null;
    P.x += P.vx * dt;
    for (const s of solids) { if (s.durch || !overlaps(box(), s)) continue;      // durchspringbare Plattformen haben keine Seiten
      const side = P.vx > 0 ? 1 : P.vx < 0 ? -1 : (P.x < s.x + s.w / 2 ? 1 : -1);
      P.x = side > 0 ? s.x - P.w / 2 : s.x + s.w + P.w / 2;
      if (s.kletterbar && s.h >= WALL_MIN_H) hit = { s, side };
      P.vx = 0;
    }
    P.x = Math.max(P.w / 2, Math.min(WORLD_W - P.w / 2, P.x));

    const wasGround = P.onGround, fallV = P.vy, vorherBoden = P.boden;
    const yVorher = P.y;
    P.y += P.vy * dt; P.onGround = false; P.boden = null;
    let kopf = null, kopfUeber = 0;                  // woran stößt er mit dem Kopf (am meisten)?
    for (const s of solids) { if (!overlaps(box(), s)) continue;
      if (s.durch && (P.vy <= 0 || yVorher > s.y + 1 || (P.durchT > 0 && s === P.durchIgnore))) continue;   // nur von oben landen
      if (P.vy > 0) { P.y = s.y; P.vy = 0; P.onGround = true; P.boden = s; P.flammenstoss = false; }
      else if (P.vy < 0) {
        const ueber = Math.min(P.x + P.w / 2, s.x + s.w) - Math.max(P.x - P.w / 2, s.x);
        if (ueber > kopfUeber) { kopf = s; kopfUeber = ueber; }
        P.y = s.y + s.h + P.h; P.vy = 0; } }
    if (kopf && fallV < -120 && kopf.kiste && !kopf.el.ganz && kopf.brand === undefined && !kopf.weg) kisteZerbrechen(kopf);   // von unten gegen die Holzkiste
    if (!P.onGround && P.vy >= 0) {                  // steht er genau auf einer Kante? Dann zählt das als Boden
      const fuss = { x: P.x - P.w / 2, y: P.y - 1, w: P.w, h: 1.5 };
      for (const s of solids) if (overlaps(fuss, s) && Math.abs(P.y - s.y) < 0.5 && !(P.durchT > 0 && s === P.durchIgnore)) { P.y = s.y; P.vy = 0; P.onGround = true; P.boden = s; P.flammenstoss = false; break; }
    }
    if (P.onGround && !wasGround && fallV > 250) {
      const k = Math.min(1, fallV / 1100);
      P.sx = 1 + 0.38 * k; P.sy = 1 - 0.32 * k;
      if (k > 0.6) { puff(P.x - 20, P.y - 6, 4, -1, 0.4); puff(P.x + 20, P.y - 6, 4, 1, 0.4); }
      if (WINTER && P.boden && P.boden.schnee) schneeWolke(P.x, P.y, 6 + Math.round(10 * k), 1);
      beep(180, 90, 0.1, 'sine', 0.1 * k + 0.03);
    }
    if (wasGround && !P.onGround && P.vy >= 0) P.coyote = 0.1;
    // weißer Puschel läuft über die Kante eines kletterbaren Blocks: nicht fallen, sondern drumherum an die Wand
    const vb = vorherBoden;
    if (wasGround && !P.onGround && P.vy >= 0 && P.form === 'normal' && vb && vb.kletterbar && !vb.rand && vb.h >= WALL_MIN_H && vb.x0 === undefined) {
      if (P.x > vb.x + vb.w && !stufeDarunter(vb, 1)) { umrunden(vb, -1); return; }    // über die rechte Kante
      if (P.x < vb.x && !stufeDarunter(vb, -1)) { umrunden(vb, 1); return; }           // über die linke Kante
    }
    if (P.boden) P.letzterBoden = P.boden; else if (P.coyote <= 0) P.letzterBoden = null;

    // An Wänden kleben kann nur der normale Puschel (Fell!) – der Feuer-Puschel prallt einfach ab
    if (hit && P.form === 'normal' && !(P.stickBlock > 0 && hit.s === P.lastWall)) {
      const toward = hit.side > 0 ? right : left;
      if (!P.onGround) attach(hit.s, hit.side);                // gegen die Wand gesprungen: sofort kleben
      else if (toward) {                                        // am Boden: erst anschmiegen, dann kleben
        P.press += dt;
        P.sx += (0.8 - P.sx) * Math.min(1, dt * 22); P.sy += (1.12 - P.sy) * Math.min(1, dt * 22);
        if (P.press > 0.14) attach(hit.s, hit.side);
      }
    } else P.press = 0;

    const speed = Math.abs(P.vx) / RUN, walking = P.onGround && speed > 0.05;
    if (walking) P.phase += dt * (7 + 13 * speed);
    P.walkAmt += ((walking ? Math.min(1, 0.35 + speed) : 0) - P.walkAmt) * Math.min(1, dt * (walking ? 10 : 7));
    const targetTilt = P.onGround ? P.vx / RUN * 0.1 : P.vx / RUN * 0.16 + P.vy / 5000;
    P.tilt += (targetTilt - P.tilt) * Math.min(1, dt * 10);
  }

  function updateWall(dt, left, right) {
    const s = P.wall, side = P.side;
    const toward = side > 0 ? right : left, away = side > 0 ? left : right;
    let climb = 0;
    if (keys.up || toward) climb -= 1;          // zur Wand drücken = hoch
    if (keys.down || away) climb += 1;          // von der Wand weg = runter
    P.climbing = climb;
    if (climb < 0) P.face = side; else if (climb > 0) P.face = -side;
    P.tilt += (0 - P.tilt) * Math.min(1, dt * 10);
    if (P.buffer > 0) {                          // Wandsprung
      P.buffer = 0; detach(true);
      P.vx = -side * 430; P.vy = -JUMP_V * 0.95; P.face = -side; P.ctrlLock = 0.14;
      P.sx = 0.72; P.sy = 1.32;
      puff(side > 0 ? s.x : s.x + s.w, P.y - P.h / 2, 7, -side);
      beep(360, 820, 0.17, 'triangle', 0.12);
      return;
    }
    P.vx = 0; P.vy = climb * CLIMB; P.y += P.vy * dt;
    for (const s2 of solids) { if (s2 === s || !overlaps(box(), s2) || (s2.durch && P.vy < 0)) continue;
      if (P.vy < 0) P.y = s2.y + s2.h + P.h;
      else { P.y = s2.y; detach(true); P.onGround = true; P.vy = 0; P.sx = 1.15; P.sy = 0.88; return; } }
    const cy = P.y - P.h / 2;
    if (cy < s.y) {                                           // oben angekommen: über die Kante ziehen
      const inset = Math.min(P.w / 2 + 6, s.w / 2);
      P.mantle = { t: 0, ax: P.x, ay: P.y, bx: side > 0 ? s.x + inset : s.x + s.w - inset, by: s.y };
      P.state = 'mantle'; P.lastWall = s; P.wall = null; P.face = side;
      beep(420, 640, 0.12, 'triangle', 0.08);
    } else if (cy > s.y + s.h) { detach(true); P.onGround = false; }
    if (climb) P.phase += dt * 15;
    P.walkAmt += ((climb ? 1 : 0) - P.walkAmt) * Math.min(1, dt * 10);
  }

  function updateMantle(dt) {
    const m = P.mantle; m.t += dt / 0.2;
    const t = Math.min(1, m.t), e = t * t * (3 - 2 * t);
    P.x = m.ax + (m.bx - m.ax) * e;
    P.y = m.ay + (m.by - m.ay) * e - Math.sin(Math.PI * t) * 16;
    if (t >= 1) { P.state = 'normal'; P.onGround = true; P.vx = 0; P.vy = 0; P.y = m.by; P.sx = 1.22; P.sy = 0.84; puff(P.x, P.y - 4, 5, 0, 0.5); }
  }

  function bewegePlattformen(dt) {
    zeit += dt;
    for (const r of mover) {
      const v = Pu.plattformVersatz(r.el, zeit);
      const nx = r.x0 + v.dx, ny = r.y0 + v.dy, dx = nx - r.x, dy = ny - r.y;
      r.vx = dx / dt; r.vy = dy / dt; r.x = nx; r.y = ny; r.el.x = nx; r.el.y = ny;
      if (P.state === 'normal' && P.onGround && P.boden === r) {          // Puschel fährt mit
        P.x += dx; P.y = r.y;
        for (const s of solids) if (s !== r && !s.durch && overlaps(box(), s)) { P.x -= dx; break; }   // nicht in Wände schieben
      } else if ((dx || dy) && P.state === 'normal' && overlaps(box(), r) && (!r.durch || (dy < 0 && P.vy >= 0 && P.y <= r.y - dy + 4))) {   // Plattform stößt an Puschel
        if (dy < 0 && P.y <= r.y - dy + 4) { P.y = r.y; if (P.vy > 0) P.vy = 0; P.onGround = true; P.boden = r; }  // hebt ihn von unten auf
        else if (dy > 0 && P.y - P.h >= r.y + r.h - dy - 4) { P.y = r.y + r.h + P.h; if (P.vy < 0) P.vy = 0; }    // drückt von oben
        else if (dx) P.x = dx > 0 ? r.x + r.w + P.w / 2 : r.x - P.w / 2;                                         // schiebt seitlich
      }
    }
  }

  function update(dt) {
    const vorherY = P.y;                                        // für „von oben draufgesprungen“
    bewegePlattformen(dt);
    updateGegner(dt);
    P.schutz = Math.max(0, (P.schutz || 0) - dt);
    const left = keys.left || held('left'), right = keys.right || held('right');
    if (jumpPressed) { P.buffer = 0.13; jumpPressed = false; }
    P.buffer -= dt; P.coyote -= dt; P.stickBlock -= dt; P.ctrlLock -= dt; P.hint -= dt;
    P.wandel = Math.max(0, P.wandel - dt * 3);
    if (P.form === 'feuer') {                                  // Funken steigen aus den Flammen
      const rate = 10 + Math.abs(P.vx) / RUN * 18 + (P.onGround ? 0 : 10);
      if (Math.random() < rate * dt) funke(P.x + (Math.random() - 0.5) * 50, P.y - 70 - Math.random() * 30, -P.vx * 0.3 + (Math.random() - 0.5) * 40, -60 - Math.random() * 90);
    }
    for (let i = funken.length - 1; i >= 0; i--) { const f = funken[i];
      f.t += dt; f.vy -= 40 * dt; f.vx *= Math.pow(0.3, dt); f.x += f.vx * dt + Math.sin(f.t * 9 + f.ph) * 18 * dt; f.y += f.vy * dt;
      if (f.t > f.life) funken.splice(i, 1); }

    if (P.state === 'wall') updateWall(dt, left, right);
    else if (P.state === 'mantle') { updateMantle(dt); P.walkAmt *= Math.max(0, 1 - dt * 10); }
    else if (P.state === 'kante') updateKante(dt);
    else if (P.state === 'nest') updateNest(dt);
    else if (P.state === 'ziel') updateZiel(dt);
    else updateNormal(dt, left, right);
    if (zielEl && P.state === 'normal' && Math.abs(P.x - zielEl.x) < 36 && P.y > zielEl.y - 150 && P.y <= zielEl.y + 6) starteZiel();

    // Blickrichtung: im Stand von vorn, beim Laufen zur Seite, beim Wenden über die Vorderansicht
    if (P.state === 'nest') P.viewT = 0;                     // im Nest schaut er nach vorn
    else if (P.state === 'ziel') P.viewT = P.ziel.blick;      // jubelt nach vorn, läuft dann nach rechts
    else if (P.state !== 'normal') P.viewT = P.face;
    else {
      const moving = Math.abs(P.vx) > 15 || left || right;
      if (P.onGround && !moving) P.idleT += dt; else P.idleT = 0;
      if (P.onGround) P.viewT = P.idleT > 0.12 ? 0 : P.face;
      else if (Math.abs(P.vx) > 40) P.viewT = P.face;
    }
    P.vview += ((P.viewT - P.viewS) * 330 - P.vview * 36) * dt; P.viewS += P.vview * dt;
    if (Math.abs(P.viewS) > 0.05) P.lastSign = Math.sign(P.viewS);
    let skewT = 0;                                            // Fell federt nach
    if (P.state === 'normal' || P.state === 'ziel') skewT = P.vx / RUN * (P.onGround ? 0.09 : 0.06);
    if (P.state === 'wall') skewT = -P.vy / CLIMB * 0.07 * P.side;
    P.vskew += ((skewT - P.skew) * 190 - P.vskew * 9) * dt; P.skew += P.vskew * dt;
    const airT = P.state === 'normal' && !P.onGround ? (P.vy < 0 ? 10 : -5) : 0;
    P.footAir += (airT - P.footAir) * Math.min(1, dt * 14);

    if (P.state === 'normal' && (P.vy > 0 || (P.onGround && P.boden && P.boden.pilz))) for (const pz of pilze) {   // Sprungpilz: von oben draufgefallen bzw. gelandet?
      const W = Pu.PILZ.breite, top = pz.y - W * 0.86;
      if ((P.onGround && P.boden && P.boden.pilz === pz) || (Math.abs(P.x - pz.x) < W / 2 + 8 && vorherY <= top + 8 && P.y >= top)) {
        const h = Pu.PILZ.hoehen[pz.kraft || 2] * ((keys.jump || keys.up || held('jump')) ? 1.12 : 1);
        P.y = top; P.vy = -Math.sqrt(2 * GRAV * h); P.onGround = false; P.boden = null; P.coyote = 0; P.buffer = 0;
        P.feder = true; P.flammenstoss = false; P.sx = 0.68; P.sy = 1.4;
        pz._boing = T; puff(pz.x - 30, top + 6, 4, -1, 0.6); puff(pz.x + 30, top + 6, 4, 1, 0.6);
        beep(220, 880, 0.28, 'sine', 0.12); setTimeout(() => beep(440, 1320, 0.18, 'triangle', 0.06), 60);
        break;
      }
    }
    const kern = { x: P.x - P.w / 2 + 8, y: P.y - P.h + 8, w: P.w - 16, h: P.h - 12 };
    if (P.state !== 'ziel' && (zonen.some(z => overlaps(kern, z)) || P.y > WORLD_H + 300)) zurueckZurFahne();   // in eine Todeszone geraten
    else if (P.state !== 'ziel' && P.state !== 'nest' && !(P.schutz > 0)) {
      const koerper = { x: P.x - P.w / 2 + 6, y: P.y - P.h + 10, w: P.w - 12, h: P.h - 10 };
      for (const g of gegner) {
        if (g.tot || g.weg) continue;
        const b = gegnerBox(g), breit = g.G.stampfBreite || 0;
        const sb = { x: b.x - breit, y: b.y, w: b.w + 2 * breit, h: b.h };   // zum Draufspringen etwas breiter (Schnecke)
        const vonOben = P.state === 'normal' && P.vy > 0 && vorherY <= b.y + (g.G.stampfToleranz || 16);
        if (vonOben && g.G.stampfbar && overlaps(koerper, sb)) draufgesprungen(g);
        else if (overlaps(koerper, b)) { autsch(g); break; }
      }
    }
    kamera(dt);
    feuerUpdate(dt);
    kistenUpdate(dt);
    winterUpdate(dt);
    P.feuerHinweis = (P.feuerHinweis || 0) - dt;
    for (const r of rueckpunkte) {                            // Rücksetzpunkte
      if (!r._aktiv && Math.abs(r.x - P.x) < 40 && P.y > r.y - 90 && P.y < r.y + 30) {
        r._aktiv = true; P.spawnX = r.x; P.spawnY = r.y;
        puff(r.x + 18, r.y - 58, 8, 1, 0.6); beep(660, 990, 0.16, 'triangle', 0.08);
      }
    }

    const K = 260, D = 13;                                    // Squash & Stretch zurückfedern
    P.vsx += (-(P.sx - 1) * K - P.vsx * D) * dt; P.sx += P.vsx * dt;
    P.vsy += (-(P.sy - 1) * K - P.vsy * D) * dt; P.sy += P.vsy * dt;
    const targetAng = P.state === 'wall' || P.state === 'kante' ? -P.side * Math.PI / 2 : 0;
    P.ang += (targetAng - P.ang) * Math.min(1, dt * 16);

    P.nextBlink -= dt;
    if (P.nextBlink <= 0) { P.blink = 0.13; P.nextBlink = 1.8 + Math.random() * 2.8; if (Math.random() < 0.2) P.nextBlink = 0.25; }
    P.blink -= dt;

    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i];
      p.t += dt; p.vy += 260 * dt; p.vx *= Math.pow(0.08, dt); p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t > p.life) parts.splice(i, 1); }

    for (const st of stars) {
      if (st.got) { st.pop += dt; continue; }
      if (st.versteckt || (st.raus !== undefined && st.raus < 0.4)) continue;   // noch in der Kiste bzw. kommt gerade heraus
      if (P.state !== 'ziel' && Math.hypot(st.x - P.x, st.y - (P.y - P.h / 2)) < 50) {
        st.got = true; score++; beep(880, 1760, 0.15, 'square', 0.06); setTimeout(() => beep(1320, 2200, 0.15, 'square', 0.05), 70);
        flieger.push({ x: st.x - camX, y: st.y - camY, t: 0, dreh: (Math.random() - 0.5) * 2 });   // fliegt zur Anzeige (Bildschirm)
      }
    }
    for (let i = flieger.length - 1; i >= 0; i--) {
      const f = flieger[i]; f.t += dt;
      if (f.t >= 0.6) { flieger.splice(i, 1); hudPop = 1; beep(1180, 1580, 0.08, 'triangle', 0.05); }
    }
    hudPop = Math.max(0, hudPop - dt * 3.2);
    punktePop = Math.max(0, punktePop - dt * 2.5);
    for (let i = punktTexte.length - 1; i >= 0; i--) { punktTexte[i].t += dt; if (punktTexte[i].t > 1.1) punktTexte.splice(i, 1); }
    for (let i = konfetti.length - 1; i >= 0; i--) {
      const c = konfetti[i]; c.t += dt; c.vy += 420 * dt; c.vx *= Math.pow(0.4, dt); c.vy = Math.min(c.vy, 120 + 40 * Math.sin(c.t * 5 + c.ph));
      c.x += (c.vx + Math.sin(c.t * 4 + c.ph) * 30) * dt; c.y += c.vy * dt; c.dreh += c.vd * dt;
      if (c.t > c.life) konfetti.splice(i, 1);
    }
    if (ende) updateEnde(dt);
  }

  // ---------- Gegner ----------
  function gegnerBox(g) {
    const [w, h] = g.G.hit;
    return g.G.laeufer ? { x: g.x - w / 2, y: g.y - h, w, h } : { x: g.x - w / 2, y: g.y - h / 2, w, h };
  }
  const weich = t => t * t * t * (t * (t * 6 - 15) + 10);     // sanft anfahren und abbremsen
  function umdrehen(g, d) { if (d === g.dir) return; g.dir = d; g.wendeStart = g.wende; g.wendeT = 0; }
  function updateGegner(dt) {
    for (const g of gegner) {
      if (g.weg) continue;
      if (g.tot) {                                            // purzelt auf den Rücken und fällt aus dem Bild
        g.tot += dt; g.vy += GRAV * 0.75 * dt; g.y += g.vy * dt; g.x += g.vx * dt;
        g.dreh += (Math.PI - g.dreh) * Math.min(1, dt * 9);
        if (g.y > camY + VIEW_H + 300 || g.tot > 4) g.weg = true;
        continue;
      }
      const G = g.G;
      if (G.laeufer) {
        const tf = g.e.tempo ? [0, 0.5, 0.75, 1, 1.35, 1.7][g.e.tempo] : 1, hw = G.hit[0] / 2; let v = G.tempo * tf;   // Tempo aus dem Editor
        const dreht = g.wendeT < 1;                              // beim Umdrehen kurz stehen bleiben
        if (G.sprung) {                                          // Fuchs: ab und zu ein Mäuselsprung nach vorn
          if (g.sprungT === undefined) g.sprungT = 1.5 + Math.random() * 2;
          if (g.luft) v *= 1.9;
          else if (!dreht && g.vy === 0 && (g.sprungT -= dt) <= 0) {
            const ziel = { x: g.x + g.dir * 120 - 1, y: g.y + 1, w: 2, h: 8 };   // nur springen, wenn dort Boden ist
            const frei = !solids.some(s => !s.durch && overlaps({ x: Math.min(g.x, ziel.x), y: g.y - 150, w: 120, h: 140 }, s));   // nichts im Weg, keine Decke
            if (solids.some(s => overlaps(ziel, s)) && frei) { g.vy = -620; g.luft = true; }
            g.sprungT = 2.2 + Math.random() * 2.5;
          }
        }
        g.lauf += ((dreht ? 0 : 1) - g.lauf) * Math.min(1, dt * 5);
        g.phase += dt * (g.typ === 'schnecke' ? 3 : g.typ === 'igel' || g.typ === 'fuchs' ? 11 : g.typ === 'hase' ? 13 : 15) * g.lauf * (0.4 + 0.6 * tf);
        let nx = g.x + g.dir * v * dt * (dreht ? 0 : Math.min(1, g.lauf * 1.4));   // läuft weich wieder an
        g.vy = Math.min(g.vy + GRAV * dt, 1400); let ny = g.y + g.vy * dt, steht = false;
        for (const s of solids) {                              // auf festem Grund landen (auch auf Plattformen)
          if (nx + hw > s.x && nx - hw < s.x + s.w && g.y <= s.y + 3 + Math.max(0, -(s.vy || 0) * dt) && ny >= s.y) { ny = s.y; g.vy = 0; steht = true; g.boden = s; }
        }
        if (steht && g.boden && g.boden.vx !== undefined && mover.includes(g.boden)) { nx += g.boden.vx * dt; }   // fährt mit
        if (g.luft && steht) { g.luft = false; if (WINTER && g.boden && g.boden.schnee) schneeWolke(nx + g.dir * 20, ny, 10, g.dir); }   // landet im Schnee
        const vorn = { x: g.dir > 0 ? nx + hw : nx - hw - 2, y: ny - G.hit[1] + 6, w: 2, h: G.hit[1] - 10 };
        const fuss = { x: nx + g.dir * (hw - 2) - 1, y: ny + 1, w: 2, h: 8 };
        const wand = solids.some(s => !s.durch && overlaps(vorn, s)) || nx - hw < 0 || nx + hw > WORLD_W;
        const kante = steht && !g.luft && !solids.some(s => overlaps(fuss, s));
        if (!dreht && (wand || kante)) umdrehen(g, -g.dir); else g.x = nx;
        g.y = ny;
        if (g.y > WORLD_H + 200) g.weg = true;
      } else {                                                // Biene fliegt ihre Bahn
        const vv = Pu.plattformVersatz(g.e, zeit), nx = g.x0 + vv.dx;
        if (Math.abs(nx - g.x) > 0.02) umdrehen(g, nx > g.x ? 1 : -1);
        g.x = nx; g.y = g.y0 + vv.dy;
      }
      if (g.wendeT < 1) {                                       // weich über die Vorderansicht drehen (0,6 s)
        g.wendeT = Math.min(1, g.wendeT + dt / 0.6);
        const k = weich(g.wendeT); g.wende = g.wendeStart + (g.dir - g.wendeStart) * k; g.hop = Math.sin(Math.PI * k);
      } else { g.wende = g.dir; g.hop = 0; }
    }
  }
  function gegnerBesiegt(g, vy) {                              // purzelt weg und bringt Punkte
    g.tot = 0.001; g.vy = vy; g.vx = P.vx * 0.25 + g.dir * 30; g.dreh = 0;
    puff(g.x, g.y - 10, 7, 0, 0.8);
    const wert = g.G.punkte || 50; punkte += wert; punktePop = 1;
    punktTexte.push({ x: g.x, y: g.y - (g.G.laeufer ? 50 : 30), t: 0, text: '+' + wert });
    beep(520, 1040, 0.12, 'square', 0.07); setTimeout(() => beep(780, 1560, 0.1, 'square', 0.05), 70);
  }
  function draufgesprungen(g) {
    gegnerBesiegt(g, -420);
    const springt = keys.jump || keys.up || held('jump');
    P.vy = springt ? -JUMP_V * 0.92 : -JUMP_V * 0.62;        // hochfedern, mit gedrückter Sprungtaste höher
    P.onGround = false; P.sx = 0.78; P.sy = 1.26; P.flammenstoss = false; P.coyote = 0;
  }
  function autsch(g) {
    puff(P.x, P.y - P.h / 2, 10, 0, 1);
    beep(330, 140, 0.25, 'square', 0.07);
    zurueckZurFahne();
  }
  function zurueckZurFahne() {
    P.state = 'normal'; P.wall = null; P.nest = null;
    P.x = P.spawnX; P.y = P.spawnY; P.vx = P.vy = 0; P.sx = 0.6; P.sy = 1.4; P.face = 1;
    P.onGround = false; camFokus = P.y; P.flammenstoss = false;
    P.schutz = 1.6;                                           // kurz geschützt und blinkt, falls ein Gegner in der Nähe ist
    beep(500, 150, 0.35, 'sawtooth', 0.06);
  }

  // ---------- Ziel: jubeln, nach rechts hinauslaufen, Sterne zählen ----------
  function konfettiWurf(x, y, n, kraft) {
    const farben = ['#ff6b6b', '#ffb347', '#ffe066', '#7bd389', '#6fb7ff', '#b28dff', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const w = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = kraft * (0.5 + Math.random() * 0.7);
      konfetti.push({ x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v, t: 0, life: 2.2 + Math.random() * 1.6, ph: Math.random() * 7,
                      dreh: Math.random() * 7, vd: (Math.random() - 0.5) * 14, farbe: farben[i % farben.length], g: 4 + Math.random() * 3 });
    }
  }
  function starteZiel() {
    P.state = 'ziel'; P.wall = null; P.nest = null;
    P.ziel = { t: 0, phase: P.onGround ? 'jubel' : 'landen', tj: 0, hops: 0, blick: 0, boden: zielEl.y };
    if (P.onGround) P.vx = 0;
    zielEl._erreicht = T;
    konfettiWurf(zielEl.x + 40, zielEl.y - 120, 70, 520);
    jingle([523, 659, 784, 1047], 110);
  }
  function updateZiel(dt) {
    const Z = P.ziel; Z.t += dt;
    const schwer = () => {                                   // einfache Schwerkraft bis zum Boden der Zielfahne
      P.vy += GRAV * dt; P.y += P.vy * dt;
      if (P.y >= Z.boden) { if (P.vy > 250) { P.sx = 1.25; P.sy = 0.8; } P.y = Z.boden; P.vy = 0; P.onGround = true; } else P.onGround = false;
    };
    if (Z.phase === 'landen') {
      P.vx *= Math.pow(0.05, dt); P.x += P.vx * dt; schwer();
      if (P.onGround) { Z.phase = 'jubel'; P.vx = 0; }
    } else if (Z.phase === 'jubel') {
      Z.tj += dt; schwer(); P.walkAmt *= Math.max(0, 1 - dt * 8);
      if (P.onGround && Z.hops < 2 && Z.tj > 0.2 + Z.hops * 0.62) {     // zwei Freudensprünge
        Z.hops++; P.vy = -640; P.onGround = false; P.sx = 0.72; P.sy = 1.32;
        puff(P.x - 22, P.y - 8, 3, -1, 0.5); puff(P.x + 22, P.y - 8, 3, 1, 0.5);
        beep(500 + Z.hops * 160, 900 + Z.hops * 200, 0.14, 'triangle', 0.08);
        konfettiWurf(P.x, P.y - P.h, 18, 300);
      }
      if (Z.hops >= 2 && P.onGround && Z.tj > 1.75) { Z.phase = 'laufen'; Z.blick = 1; P.face = 1; }
    } else {                                                  // nach rechts aus dem Bild
      P.vx = Math.min(RUN * 1.15, P.vx + ACC * 0.8 * dt); P.x += P.vx * dt;
      P.y = Z.boden; P.vy = 0; P.onGround = true;
      const speed = P.vx / RUN; P.phase += dt * (7 + 13 * speed);
      P.walkAmt += (Math.min(1, 0.35 + speed) - P.walkAmt) * Math.min(1, dt * 10);
      if (!ende && P.x - camX > VIEW_W + 90) starteEnde();
    }
  }
  function starteEnde() {
    ende = { t: 0, gezaehlt: 0, zeiten: [], naechster: 0.95, fertig: false, fertigT: 0, sterneFertig: false, punkteAnz: 0, punkteT: -9 };
    if (optionen.geschafft) try { optionen.geschafft({ sterne: score, gesamt: stars.length, punkte }); } catch (_) {}   // Fortschritt merken
    jingle([784, 988, 1175, 1568], 120);
  }
  function updateEnde(dt) {
    ende.t += dt;
    if (ende.fertig || ende.t < ende.naechster) return;
    const ziel = angekommen(), abstand = Math.max(0.09, Math.min(0.32, 2.6 / Math.max(1, ziel)));
    if (ende.gezaehlt < ziel) {                               // 1. Sterne einzeln zählen
      ende.gezaehlt++; ende.zeiten.push(ende.t); ende.naechster = ende.t + abstand;
      beep(523 * Math.pow(1.0595, Math.min(24, ende.gezaehlt * 2)), 523 * Math.pow(1.0595, Math.min(24, ende.gezaehlt * 2) + 3), 0.12, 'square', 0.05);
      return;
    }
    if (!ende.sterneFertig) {
      ende.sterneFertig = true; ende.naechster = ende.t + 0.35;
      if (stars.length && ziel === stars.length) { ende.alle = true; jingle([1047, 1319, 1568, 2093], 100); }
      return;
    }
    if (ende.punkteAnz < punkte) {                            // 2. Punkte hochzählen
      ende.punkteAnz = Math.min(punkte, ende.punkteAnz + 10); ende.punkteT = ende.t;
      ende.naechster = ende.t + Math.max(0.025, Math.min(0.07, 1.2 / (punkte / 10)));
      beep(880 + Math.min(800, ende.punkteAnz), 1100 + Math.min(800, ende.punkteAnz), 0.04, 'square', 0.03);
      return;
    }
    ende.fertig = true; ende.fertigT = ende.t;
  }
  function endeAktion(was) {
    if (was === 'nochmal' && optionen.nochmal) optionen.nochmal();
    if (was === 'weiter' && optionen.weiter) optionen.weiter();
    if (was === 'zurueck' && optionen.zurueck) optionen.zurueck();
  }

  // ---------- Kamera ----------
  // waagerecht: folgt Puschel direkt; senkrecht: bleibt beim normalen Hüpfen ruhig,
  // folgt beim Hochklettern und Fallen und schaut beim Fallen etwas voraus.
  const camYmax = () => WORLD_H - VIEW_H, camYziel = f => f - VIEW_H * 0.64;
  const begrenzeY = y => WORLD_H <= VIEW_H ? WORLD_H - VIEW_H : Math.max(0, Math.min(camYmax(), y));
  let camFokus = start.y;
  let camX = Math.max(0, Math.min(WORLD_W - 960, start.x - 380)), camY = begrenzeY(camYziel(start.y));
  const camYstart = camY;
  function kamera(dt) {
    if ((P.onGround && P.state === 'normal') || P.state !== 'normal') camFokus = P.y;
    else { if (P.y > camFokus) camFokus = P.y; if (P.y < camFokus - 170) camFokus = P.y + 170; }
    const voraus = P.state === 'normal' && P.vy > 350 ? Math.min(170, (P.vy - 350) * 0.3) : 0;
    const ziel = begrenzeY(camYziel(camFokus) + voraus);
    camY += (ziel - camY) * Math.min(1, dt * (P.vy > 600 ? 9 : 5));
  }

  // ---------- Zeichnen ----------
  let T = 0;
  function drawButton(b, icon, active) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7);
    ctx.fillStyle = active ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
    ctx.fillStyle = 'rgba(40,60,80,0.75)';
    ctx.save(); ctx.translate(b.x, b.y); ctx.beginPath();
    if (icon === 'left') { ctx.moveTo(18, -24); ctx.lineTo(-22, 0); ctx.lineTo(18, 24); }
    if (icon === 'right') { ctx.moveTo(-18, -24); ctx.lineTo(22, 0); ctx.lineTo(-18, 24); }
    if (icon === 'up') { ctx.moveTo(-24, 16); ctx.lineTo(0, -22); ctx.lineTo(24, 16); }
    if (icon === 'down') { ctx.moveTo(-24, -16); ctx.lineTo(0, 22); ctx.lineTo(24, -16); }
    if (icon === 'jump') { ctx.moveTo(-26, 16); ctx.lineTo(0, -24); ctx.lineTo(26, 16); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.rect(-26, 22, 52, 7); }
    if (icon === 'aus') { ctx.fillStyle = '#3d8fe0'; ctx.moveTo(0, -20); ctx.quadraticCurveTo(15, 0, 12, 8); ctx.arc(0, 8, 12, 0.1, Math.PI - 0.1); ctx.quadraticCurveTo(-15, 0, 0, -20); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function bubble(msg, y) {
    ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (ctx.measureText(msg).width + 40 > VIEW_W - 320) ctx.font = 'bold 17px system-ui, sans-serif';   // lange Hinweise etwas kleiner
    const w = ctx.measureText(msg).width + 40;
    ctx.fillStyle = 'rgba(30,50,70,0.6)'; rr(ctx, VIEW_W / 2 - w / 2, y - 21, w, 42, 21); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(msg, VIEW_W / 2, y + 1); ctx.textAlign = 'left';
  }

  // Grüne Strickmütze mit Bommel (Winterwelt). Lage in Pixeln des jeweiligen Puschel-Bildes.
  const MUETZE = { vorn: { x: 20.4, y: -79.0, w: 274.7, h: 196.3, tex: 'muetzeVorn' }, seite: { x: -16.2, y: -61.1, w: 210.8, h: 165.4, tex: 'muetzeSeite' } };
  function muetze(art, x0, y0, kx, ky) {
    const m = MUETZE[art], t = Pu.TEXTUREN[m.tex]; if (!t || !t.bild || !t.bild.complete || !t.bild.naturalWidth) return;
    const w = m.w * kx, h = m.h * ky, x = x0 + m.x * kx, y = y0 + m.y * ky;
    const wipp = Math.sin(T * 9) * Math.min(1, Math.abs(P.vx) / RUN) * 0.03 + Math.max(-0.08, Math.min(0.08, P.vy / 9000));   // Bommel wippt beim Laufen und Springen
    ctx.save(); ctx.translate(x + w / 2, y + h * 0.85); ctx.rotate(wipp); ctx.translate(-(x + w / 2), -(y + h * 0.85));
    const M = ctx.getTransform();                       // Maßstab auch bei Drehung (an der Wand) richtig bestimmen
    ctx.drawImage(scharf(t.bild, w * Math.hypot(M.a, M.b) * 1.1), x, y, w, h); ctx.restore();
  }
  function drawPuschel(px) {
    const wA = P.walkAmt, ph = P.phase;
    const va = Math.min(1, Math.abs(P.viewS));
    const sg = P.viewS > 0.001 ? 1 : P.viewS < -0.001 ? -1 : P.lastSign;
    const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const sideA = sm((va - 0.25) / 0.5);                 // Seitenansicht blendet über der Vorderansicht ein
    const frontA = 1 - sm((sideA - 0.88) / 0.12);        // Vorderansicht verschwindet erst ganz am Ende
    let sx = P.sx * (1 - 0.06 * Math.sin(Math.PI * va)), sy = P.sy, bob = 0, rock = 0;
    const grounded = ((P.state === 'normal' || P.state === 'ziel') && P.onGround) || P.state === 'wall';
    if (grounded && wA > 0.01) {
      bob = (1 - Math.cos(2 * ph)) / 2 * 8 * wA;
      rock = Math.sin(ph) * 0.035 * wA;
      const contact = (1 + Math.cos(2 * ph)) / 2 * wA;
      sy *= 1 - 0.04 * contact + 0.02 * wA; sx *= 1 + 0.035 * contact;
    }
    const idle = ((P.state === 'normal' || P.state === 'ziel') && P.onGround && Math.abs(P.vx) < 20) || (P.state === 'wall' && !P.climbing);
    if (idle) { const br = Math.sin(T * 3.2) * 0.028 * (1 - wA); sy *= 1 + br; sx *= 1 - br * 0.8; }
    if (P.state === 'wall') { sy *= 0.93; sx *= 1.05; }
    const wallness = Math.abs(Math.sin(P.ang));
    const feetDist = P.h / 2 * (1 - wallness) + (P.w / 2 - 6) * wallness;
    const blinking = P.blink > 0;
    if (P.form === 'feuer') { zeichneFeuer(px, { va, sg, sx, sy, bob, rock, feetDist, blinking }); return; }

    ctx.save();
    ctx.translate(px, P.y - P.h / 2);
    ctx.rotate(P.ang + (P.state === 'normal' ? P.tilt : 0) + rock);
    ctx.translate(0, feetDist);
    ctx.transform(1, 0, P.skew, 1, 0, 0);
    ctx.scale(sx, sy);
    if (frontA > 0.01) {
      const img = blinking ? BILDER.vornBlinzeln : BILDER.vorn;
      ctx.save(); ctx.globalAlpha = frontA; ctx.translate(sg * va * 9, -bob * DS);
      if (img.complete) ctx.drawImage(scharf(img, FRONT_W * scale * dpr * 1.1), -FRONT_W / 2, -FRONT_FEET, FRONT_W, FRONT_H);
      if (WINTER) muetze('vorn', -FRONT_W / 2, -FRONT_FEET, FRONT_W / 320, FRONT_H / 310);
      ctx.restore();
    }
    if (sideA > 0.01) {
      ctx.save(); ctx.globalAlpha = sideA;
      ctx.translate(-sg * (1 - va) * 12, 0);
      ctx.scale(sg * DS, DS);                              // ab hier: Pixel des Seitenbildes (Füße bei y = 0)
      const S = 17, L = 12;
      const foot = (i, restX, w, hgt, far) => {
        const f = ph + i * Math.PI;
        const dx = -S * Math.cos(f) * wA;
        const lift = Math.max(0, Math.sin(f)) * L * wA + P.footAir * (far ? 0.8 : 1);
        const x = restX + dx - P.footAir * 0.4, yb = -lift;
        const g = ctx.createLinearGradient(0, yb - hgt, 0, yb);
        g.addColorStop(0, far ? '#c2b6ab' : '#ddd2c7'); g.addColorStop(0.65, far ? '#b8aba0' : '#d2c6bb'); g.addColorStop(1, far ? '#978a80' : '#a6988d');
        ctx.fillStyle = g; rr(ctx, x - w / 2, yb - hgt, w, hgt, [hgt * 0.5, hgt * 0.6, hgt * 0.45, hgt * 0.3]); ctx.fill();
        ctx.strokeStyle = far ? 'rgba(120,105,95,0.5)' : 'rgba(140,124,113,0.6)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(x + w / 2 - hgt * 0.5, yb - hgt * 0.38, hgt * 0.32, -0.5, 1.3); ctx.stroke();
      };
      foot(1, 52, 44, 22, true);
      foot(0, 22, 56, 26, false);
      const img = blinking ? BILDER.seiteBlinzeln : BILDER.seite;
      if (img.complete) ctx.drawImage(scharf(img, IMG_W * DS * scale * dpr * 1.1), -IMG_W / 2, -IMG_H - bob + 2, IMG_W, IMG_H);
      if (WINTER) muetze('seite', -IMG_W / 2, -IMG_H - bob + 2, 1, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  // Feuer-Puschel: gleiche Bewegung wie der normale, dazu züngelnde Flammen und Leuchten
  // Bild in waagerechten Streifen zeichnen: oben züngeln die Flammen, das Gesicht bleibt ruhig
  const flammenPuffer = new Map();
  function flammenBild(bild, x0, y0, w, h, staerke, wind, gesichtBis, geraetBreite) {
    if (!bild.complete || !bild.naturalWidth) return;
    const img = geraetBreite ? scharf(bild, geraetBreite) : bild;   // in passender Größe, sonst flimmert es
    // Zeile für Zeile verschieben (unsichtbare Fläche), dann in einem Stück zeichnen: keine Nähte
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = iw / w, pad = Math.ceil(34 * Math.min(1, k * 3));
    let c = flammenPuffer.get(img);
    if (!c) { c = document.createElement('canvas'); c.width = iw + 2 * pad; c.height = ih; flammenPuffer.set(img, c); }
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    for (let y = 0; y < ih; y++) {
      const rel = y / ih;                                   // 0 = oben, 1 = unten
      const oben = Math.max(0, (gesichtBis - rel) / gesichtBis), unten = rel > 0.8 ? (rel - 0.8) / 0.2 : 0;
      const amp = (Math.pow(oben, 1.3) * 3.6 + unten * 0.9) * staerke * k;
      const dx = (Math.sin(rel * 22 - T * 9) + 0.6 * Math.sin(rel * 9.2 + T * 5.3)) * amp + wind * k * Math.pow(oben, 1.5);
      g.drawImage(img, 0, y, iw, 1, pad + dx, y, iw, 1);
    }
    ctx.drawImage(c, x0 - pad / k, y0, w + 2 * pad / k, h);
  }
  function zeichneFeuer(px, a) {
    const cyKoerper = P.y - P.h / 2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';  // warmes Leuchten
    const puls = 0.22 + 0.05 * Math.sin(T * 7.3) + 0.03 * Math.sin(T * 13.1);
    const g = ctx.createRadialGradient(px, cyKoerper, 10, px, cyKoerper, 95);
    g.addColorStop(0, `rgba(255,170,70,${puls})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, cyKoerper, 95, 0, 7); ctx.fill(); ctx.restore();

    // Ansicht wie beim weißen Puschel: vorn im Stand, seitlich beim Laufen, an der Wand um 90° gedreht
    const va = a.va, sg = a.sg;
    const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const sideA = sm((va - 0.25) / 0.5), frontA = 1 - sm((sideA - 0.88) / 0.12);
    const wand = P.state === 'wall', lauf = P.state === 'normal' || P.state === 'ziel' ? P.vx / RUN : 0;

    ctx.save();
    ctx.translate(px, cyKoerper);
    ctx.rotate(P.ang + (P.state === 'normal' ? P.tilt : 0) + a.rock);   // genau wie beim weißen Puschel
    ctx.translate(0, a.feetDist);
    ctx.transform(1, 0, P.skew, 1, 0, 0);
    ctx.scale(a.sx, a.sy * (1 + 0.015 * Math.sin(T * 11)));
    if (frontA > 0.01) {
      ctx.save(); ctx.globalAlpha = frontA; ctx.translate(sg * va * 7, -a.bob * DS);
      flammenBild(a.blinking ? BILDER.feuerBlinzeln : BILDER.feuer, -FEUER_W / 2, -FEUER_FEET, FEUER_W, FEUER_H, 1, -lauf * 5, 0.48, FEUER_W * scale * dpr * 1.1);
      ctx.restore();
    }
    if (sideA > 0.01) {
      ctx.save(); ctx.globalAlpha = sideA;
      ctx.translate(-sg * (1 - va) * 12, 0);
      ctx.scale(sg * FS_DS, FS_DS);                         // ab hier: Pixel des Seitenbildes (Füße bei y = 0)
      const wA = P.walkAmt, ph = P.phase, S = 17, L = 12;
      const fuss = (i, restX, w, hgt, hinten) => {
        const f = ph + i * Math.PI;
        const dx = -S * Math.cos(f) * wA;
        const lift = Math.max(0, Math.sin(f)) * L * wA + P.footAir * (hinten ? 0.8 : 1);
        const x = restX + dx - P.footAir * 0.4, yb = -lift;
        const gr = ctx.createLinearGradient(0, yb - hgt, 0, yb);
        gr.addColorStop(0, hinten ? '#ee8a3e' : '#ffb35a'); gr.addColorStop(0.6, hinten ? '#e2702f' : '#f7953f'); gr.addColorStop(1, hinten ? '#c24f22' : '#dd6328');
        ctx.fillStyle = gr; rr(ctx, x - w / 2, yb - hgt, w, hgt, [hgt * 0.5, hgt * 0.6, hgt * 0.45, hgt * 0.3]); ctx.fill();
        ctx.fillStyle = hinten ? 'rgba(255,200,120,0.25)' : 'rgba(255,225,150,0.45)';   // kleiner Glanz oben
        ctx.beginPath(); ctx.ellipse(x - w * 0.12, yb - hgt * 0.62, w * 0.22, hgt * 0.16, 0, 0, 7); ctx.fill();
      };
      fuss(1, 40, 30, 22, true);                            // hinterer Fuß
      fuss(0, 15, 46, 27, false);                           // vorderer Fuß
      // Flammen wehen beim Laufen nach hinten (lokal: -x ist immer hinten)
      flammenBild(a.blinking ? BILDER.feuerSeiteBlinzeln : BILDER.feuerSeite, -FS_W / 2, -FS_FUSS - a.bob, FS_W, FS_H,
                  1 / FS_DS, -Math.abs(lauf) * 14 - (wand ? Math.abs(P.vy) / CLIMB * 6 : 0), 0.45, FS_W * FS_DS * scale * dpr * 1.1);
      ctx.restore();
    }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    const target = Math.max(0, Math.min(WORLD_W - VIEW_W, P.x - VIEW_W * 0.4));
    if (!(P.state === 'ziel' && P.ziel.phase === 'laufen')) camX += (target - camX) * 0.12;   // beim Hinauslaufen bleibt die Kamera stehen
    const cam = Math.round(camX), camYr = Math.round(camY);

    if (!Pu.zeichneHintergrund(ctx, VIEW_W, VIEW_H, cam, camYr - camYstart, level.hintergrund))
      Pu.zeichneHimmel(ctx, VIEW_W, VIEW_H, cam, T, clouds, WORLD_W, false, camYr - camYstart);
    zeichneFlocken(false);

    const info = { T, editor: false, levelH: WORLD_H };
    ctx.save(); ctx.translate(-cam, -camYr);
    const sichtbar = e => { if (e._weg) return false; const g = Pu.grenzen(e, WORLD_H); return g.x < cam + VIEW_W + 50 && g.x + g.w > cam - 50 && g.y < camYr + VIEW_H + 50 && g.y + g.h > camYr - 50; };
    hinten.forEach(e => sichtbar(e) && ELEMENTE[e.typ].zeichnen(ctx, e, info));
    gelaende.forEach(e => sichtbar(e) && ELEMENTE[e.typ].zeichnen(ctx, e, info));
    zeichneSchneeImWeltbild();
    vorn.forEach(e => sichtbar(e) && ELEMENTE[e.typ].zeichnen(ctx, e, info));
    stars.forEach(st => {
      if (st.versteckt) return;
      if (!st.got && st.raus !== undefined && st.raus < 1) {   // springt aus der Kiste: wächst und rutscht an seinen Platz
        const k = st.raus, e2 = 1 - Math.pow(1 - k, 3), gr = 0.3 + 0.7 * e2 + Math.sin(Math.PI * k) * 0.25;
        const y = st.vonY + (st.y - st.vonY) * e2;
        ctx.save(); ctx.translate(st.x, y); ctx.scale(gr, gr); ctx.translate(-st.x, -y);
        ELEMENTE.stern.zeichnen(ctx, { x: st.x, y }, info); ctx.restore();
      } else if (!st.got) ELEMENTE.stern.zeichnen(ctx, st, info);
      else if (st.pop < 0.35) {                               // Glitzerring am Fundort
        const k = st.pop / 0.35; ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(st.x, st.y, 14 + 34 * k, 0, 7); ctx.stroke();
        for (let i = 0; i < 6; i++) { const w = i * Math.PI / 3 + k; ctx.beginPath(); ctx.arc(st.x + Math.cos(w) * (18 + 40 * k), st.y + Math.sin(w) * (18 + 40 * k), 3 * (1 - k) + 1, 0, 7); ctx.fillStyle = '#fff6c4'; ctx.fill(); }
        ctx.restore(); }
    });
    const nestInfo = st => ({ T, nest: { spielerX: P.x, aufgeregt: st._auf, besetzt: !!(P.nest && P.nest.e === st) } });
    const besetzt = st => !!(P.nest && P.nest.e === st);                // nur wer drin sitzt, steckt hinter dem vorderen Nestrand
    stationen.forEach(st => sichtbar(st) && Pu.nestZeichnen(ctx, st, nestInfo(st), besetzt(st) ? 'hinten' : 'alles'));
    gegner.forEach(g => {
      if (g.weg) return; const b = gegnerBox(g);
      if (b.x > cam + VIEW_W + 80 || b.x + b.w < cam - 80 || b.y > camYr + VIEW_H + 80 || b.y + b.h < camYr - 120) return;
      Pu.zeichneGegner(ctx, g.typ, g.x, g.y, T, { phase: g.phase, wende: g.wende, dreh: g.dreh, lauf: g.lauf, hop: g.hop, luft: g.luft ? g.vy : 0 });
    });
    const blinkt = P.schutz > 0 && Math.floor(P.schutz * 10) % 2 === 0;
    if (blinkt) ctx.globalAlpha = 0.35;
    if (P.onGround && (P.state === 'normal' || P.state === 'ziel')) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(P.x + 5 * P.viewS, P.y + 2, (34 - 2 * Math.abs(P.viewS)) * P.sx, 6, 0, 0, 7); ctx.fill(); }
    drawPuschel(P.x);
    ctx.globalAlpha = 1;
    konfetti.forEach(c => {
      const a = Math.min(1, (c.life - c.t) * 2); ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(c.x, c.y); ctx.rotate(c.dreh);
      ctx.scale(1, Math.abs(Math.cos(c.t * 6 + c.ph)) * 0.8 + 0.2); ctx.fillStyle = c.farbe; ctx.fillRect(-c.g / 2, -c.g * 0.35, c.g, c.g * 0.7); ctx.restore(); });
    stationen.forEach(st => sichtbar(st) && besetzt(st) && Pu.nestZeichnen(ctx, st, nestInfo(st), 'vorn'));
    punktTexte.forEach(p => {                                  // „+50“ steigt auf und verblasst
      const k = p.t / 1.1, sc = 1 + 0.4 * Math.max(0, 1 - p.t / 0.15);
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(p.x, p.y - 46 * Math.sqrt(k)); ctx.scale(sc, sc);
      ctx.font = 'bold 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,50,90,0.85)'; ctx.strokeText(p.text, 0, 0); ctx.fillStyle = '#fff2a8'; ctx.fillText(p.text, 0, 0);
      ctx.restore(); });
    rauch.forEach(r => {                                      // weicher, durchscheinender Rauch
      const a = Math.max(0, 1 - r.t / r.life) * Math.min(1, r.t * 6), g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.r);
      if (r.dampf) { g.addColorStop(0, `rgba(245,248,252,${0.55 * a})`); g.addColorStop(1, 'rgba(245,248,252,0)'); }
      else { g.addColorStop(0, `rgba(96,86,80,${0.34 * a})`); g.addColorStop(0.6, `rgba(110,100,95,${0.18 * a})`); g.addColorStop(1, 'rgba(120,110,105,0)'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fill(); });
    if (stossRing) {                                           // Flammenring beim Flammenstoß
      const k = stossRing.t / 0.35;
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ff8a2a'; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.ellipse(stossRing.x, stossRing.y + 8 * k, 18 + 46 * k, 6 + 10 * k, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 3 * (1 - k);
      ctx.beginPath(); ctx.ellipse(stossRing.x, stossRing.y + 8 * k, 12 + 34 * k, 4 + 7 * k, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    zeichneKistenReste();
    parts.forEach(p => { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life) * 0.9;
      if (p.asche) { ctx.fillStyle = '#3b2b22'; ctx.fillRect(p.x - p.r, p.y - p.r * 0.6, p.r * 2, p.r * 1.2); return; }
      ctx.fillStyle = p.feuer ? '#ffb347' : WINTER ? '#ffffff' : '#f1e2cf'; ctx.strokeStyle = p.feuer ? 'rgba(220,80,30,0.5)' : WINTER ? 'rgba(140,170,205,0.5)' : 'rgba(150,120,95,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.globalAlpha = 1;
    if (funken.length) {                                      // Funken: kräftig gefärbt, damit man sie auch vor hellem Himmel sieht
      ctx.save();
      funken.forEach(f => { const k = 1 - f.t / f.life, fl = 0.75 + 0.25 * Math.sin(f.t * 30 + f.ph), r = f.r * (0.5 + 0.5 * k);
        ctx.globalAlpha = Math.max(0, k) * fl * 0.35; ctx.fillStyle = '#ff8a2a';
        ctx.beginPath(); ctx.arc(f.x, f.y, r * 2.2, 0, 7); ctx.fill();
        ctx.globalAlpha = Math.max(0, k) * fl;
        ctx.fillStyle = k > 0.6 ? '#ffc93c' : k > 0.3 ? '#ff7f24' : '#d9381e';
        ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 7); ctx.fill(); });
      ctx.restore(); ctx.globalAlpha = 1;
    }
    if (P.wandel > 0) {                                       // Verwandlungsblitz
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const r = 30 + (1 - P.wandel) * 70, gg = ctx.createRadialGradient(P.x, P.y - P.h / 2, 0, P.x, P.y - P.h / 2, r);
      gg.addColorStop(0, P.form === 'feuer' ? `rgba(255,200,90,${0.7 * P.wandel})` : `rgba(255,255,255,${0.7 * P.wandel})`); gg.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(P.x, P.y - P.h / 2, r, 0, 7); ctx.fill(); ctx.restore();
    }
    zeichneSchneeTeile();
    ctx.restore();
    zeichneFlocken(true);

    // Anzeige oben links
    const hp = Math.sin(hudPop * Math.PI) * hudPop;            // kurzes Aufhüpfen, wenn ein Stern ankommt
    Pu.zeichneStern(ctx, 36, 36, 18 * (1 + 0.45 * hp), hp * 0.4);
    ctx.save(); ctx.translate(62, 37); ctx.scale(1 + 0.25 * hp, 1 + 0.25 * hp);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(30,50,70,0.6)'; ctx.lineWidth = 5;
    ctx.font = 'bold 30px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const txt = angekommen() + ' / ' + stars.length; ctx.strokeText(txt, 0, 0); ctx.fillText(txt, 0, 0); ctx.restore();
    if (gegner.length || punkte) {                             // Punkte unter den Sternen
      const pp = 1 + 0.3 * Math.sin(punktePop * Math.PI) * punktePop;
      ctx.save(); ctx.translate(20, 76); ctx.scale(pp, pp); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.font = 'bold 22px system-ui, sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30,50,70,0.6)'; ctx.fillStyle = '#fff';
      const pt = punkte + ' Punkte'; ctx.strokeText(pt, 0, 0); ctx.fillText(pt, 0, 0); ctx.restore();
    }
    flieger.forEach(f => {                                     // eingesammelte Sterne fliegen in die Anzeige
      const k = Math.min(1, f.t / 0.6), e = k * k * (3 - 2 * k);
      const mx = (f.x + 36) / 2, my = Math.min(f.y, 36) - 90;
      const x = (1 - e) * (1 - e) * f.x + 2 * (1 - e) * e * mx + e * e * 36, y = (1 - e) * (1 - e) * f.y + 2 * (1 - e) * e * my + e * e * 36;
      Pu.zeichneStern(ctx, x, y, 21 - 4 * e + Math.sin(k * Math.PI) * 6, f.dreh * k * 6);
    });
    if (ende) zeichneEnde();

    // Hinweise: immer nur einer, ganz oben (verdeckt Puschel nicht)
    if (P.state === 'ziel') { /* keine Hinweise und Knöpfe beim Jubeln */ }
    else if (P.hint > 0) bubble(showTouch ? 'An der Wand:  ▲ hoch  ·  ▼ runter  ·  Sprung = abspringen'
                                     : 'An der Wand:  ↑ ↓ klettern  ·  Leertaste = abspringen', 36);
    else if (P.feuerHinweis > 0) bubble('In der Luft nochmal springen = Flammenstoß · Holz brennt · ' + (showTouch ? 'Tropfen' : 'S') + ' = Feuer aus', 36);
    if (P.state === 'ziel') { }
    else if (showTouch) {
      const onWall = P.state === 'wall';
      drawButton(buttons.left, onWall ? (P.side < 0 ? 'up' : 'down') : 'left', held('left') || keys.left);
      drawButton(buttons.right, onWall ? (P.side > 0 ? 'up' : 'down') : 'right', held('right') || keys.right);
      drawButton(buttons.jump, 'jump', held('jump') || keys.jump);
      if (P.form === 'feuer') drawButton(buttons.aus, 'aus', held('aus'));
    } else if (!usedKeyboard || !hasFocus) {
      bubble(hasFocus ? '← → laufen   ·   Leertaste springen   ·   an Wänden klettern'
                      : 'Ins Spiel klicken, dann: ← → laufen · Leertaste springen', VIEW_H - 41);
    }
  }

  // ---------- Schlussbild: Geschafft! und Sterne zählen ----------
  function zeichneEnde() {
    const t = ende.t, a = Math.min(1, t / 0.5);
    ctx.save();
    ctx.fillStyle = `rgba(20,35,55,${0.5 * a})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const k = Math.min(1, t / 0.5), c1 = 1.70158, e = 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);   // federt auf
    const W = Math.min(600, VIEW_W - 40), H = 420, cx = VIEW_W / 2, cy = VIEW_H / 2 + 4, mitPunkte = gegner.length > 0 || punkte > 0;
    ctx.translate(cx, cy); ctx.scale(e, e);
    ctx.fillStyle = '#fffaf0'; rr(ctx, -W / 2, -H / 2, W, H, 28); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#f0c96a'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(0, -H / 2 + 58); ctx.rotate(Math.sin(t * 2.4) * 0.03);
    ctx.font = 'bold 52px system-ui, sans-serif'; ctx.lineWidth = 9; ctx.strokeStyle = '#ffffff'; ctx.strokeText('Geschafft!', 0, 0);
    ctx.fillStyle = '#3f9a4b'; ctx.fillText('Geschafft!', 0, 0); ctx.restore();
    const n = stars.length, sterneY = -50;
    if (n === 0) {
      ctx.font = 'bold 22px system-ui, sans-serif'; ctx.fillStyle = '#6b5a48'; ctx.fillText('In diesem Level gibt es keine Sterne.', 0, sterneY);
    } else if (n <= 16) {                                       // jeder Stern hat seinen Platz und springt beim Zählen hinein
      const reihen = n <= 8 ? 1 : 2, proReihe = Math.ceil(n / reihen), gr = Math.min(50, (W - 70) / proReihe);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / proReihe), sp = i % proReihe, inReihe = Math.min(proReihe, n - r * proReihe);
        const x = (sp - (inReihe - 1) / 2) * gr, y = sterneY + (reihen === 1 ? 0 : (r - 0.5) * gr);
        if (i < ende.gezaehlt) {
          const seit = t - ende.zeiten[i], sc = 1 + 0.7 * Math.max(0, 1 - seit / 0.22) * Math.sin(Math.min(1, seit / 0.22) * Math.PI);
          Pu.zeichneStern(ctx, x, y, gr * 0.4 * sc, Math.sin(t * 2 + i) * 0.06);
        } else {
          ctx.save(); ctx.globalAlpha = 0.25; ctx.filter = 'grayscale(1)'; Pu.zeichneStern(ctx, x, y, gr * 0.38, 0); ctx.restore();
        }
      }
    } else {                                                    // viele Sterne: großer Stern und Zahl
      const seit = ende.zeiten.length ? t - ende.zeiten[ende.zeiten.length - 1] : 9, sc = 1 + 0.25 * Math.max(0, 1 - seit / 0.15);
      Pu.zeichneStern(ctx, 0, sterneY, 34 * sc, Math.sin(t * 2) * 0.08);
    }
    ctx.font = 'bold 36px system-ui, sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff';
    const zahl = ende.gezaehlt + ' / ' + n, zy = n > 8 && n <= 16 ? 34 : 20;
    if (n) { ctx.strokeText(zahl, 0, zy); ctx.fillStyle = '#c8861a'; ctx.fillText(zahl, 0, zy); }
    if (ende.alle) {
      const p = 1 + Math.sin(t * 6) * 0.04;
      ctx.save(); ctx.translate(0, zy + 32); ctx.scale(p, p); ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = '#e0573a'; ctx.fillText('★ Alle Sterne gefunden! ★', 0, 0); ctx.restore();
    }
    if (mitPunkte && ende.sterneFertig) {                       // Punkte für besiegte Gegner
      const pp = 1 + 0.18 * Math.max(0, 1 - (t - ende.punkteT) / 0.12);
      ctx.save(); ctx.translate(0, zy + 70); ctx.scale(pp, pp);
      ctx.font = 'bold 30px system-ui, sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff';
      const pt = ende.punkteAnz + ' Punkte'; ctx.strokeText(pt, 0, 0); ctx.fillStyle = '#4b63c9'; ctx.fillText(pt, 0, 0); ctx.restore();
    }
    endeKnoepfe = [];
    if (ende.fertig && t - ende.fertigT > 0.3) {
      const kn = [];
      if (optionen.zurueck) kn.push(['zurueck', optionen.zurueckText || 'Zurück', '#5b9bd5']);
      if (optionen.nochmal) kn.push(['nochmal', '↻  Nochmal', '#4cbb5e']);
      if (optionen.weiter) kn.push(['weiter', '▶  Weiter', '#f39a1f']);
      const bw = Math.min(210, (W - 60 - (kn.length - 1) * 20) / Math.max(1, kn.length)), bh = 52, by = H / 2 - bh / 2 - 22;
      const ein = Math.min(1, (t - ende.fertigT - 0.3) / 0.25);
      kn.forEach(([was, text, farbe], i) => {
        const bx = (i - (kn.length - 1) / 2) * (bw + 20);
        ctx.save(); ctx.globalAlpha = ein; ctx.translate(bx, by + (1 - ein) * 12);
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; rr(ctx, -bw / 2, -bh / 2 + 4, bw, bh, 18); ctx.fill();
        ctx.fillStyle = farbe; rr(ctx, -bw / 2, -bh / 2, bw, bh, 18); ctx.fill();
        ctx.font = 'bold 22px system-ui, sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(text, 0, 1);
        ctx.restore();
        endeKnoepfe.push({ was, x: cx + (bx - bw / 2) * e, y: cy + (by - bh / 2) * e, w: bw * e, h: bh * e });
      });
    }
    ctx.restore();
  }

  // ---------- Starten / Beenden ----------
  let raf = 0, last = 0, laeuft = false;
  function frame(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    while (dt > 1e-5) { const s = Math.min(dt, 1 / 120); update(s); dt -= s; }   // winzige Rechenreste weglassen
    draw();
    if (laeuft) raf = requestAnimationFrame(frame);
  }
  const ro = new ResizeObserver(resize);
  const spiel = {
    P, gegner, stars, solids, get camX() { return camX; }, get camY() { return camY; }, get ende() { return ende; }, get score() { return score; }, get punkte() { return punkte; }, get endeKnoepfe() { return endeKnoepfe; },
    start() {
      if (laeuft) return; laeuft = true;
      addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp);
      addEventListener('blur', onBlur); addEventListener('focus', onFocus);
      cv.addEventListener('pointerdown', onPDown); cv.addEventListener('pointermove', onPMove);
      cv.addEventListener('pointerup', onPUp); cv.addEventListener('pointercancel', onPUp);
      cv.tabIndex = 0; try { cv.focus({ preventScroll: true }); } catch (_) {}
      hasFocus = document.hasFocus();
      ro.observe(cv); resize();
      last = performance.now(); raf = requestAnimationFrame(frame);
    },
    stop() {
      laeuft = false; cancelAnimationFrame(raf); ro.disconnect();
      removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', onBlur); removeEventListener('focus', onFocus);
      cv.removeEventListener('pointerdown', onPDown); cv.removeEventListener('pointermove', onPMove);
      cv.removeEventListener('pointerup', onPUp); cv.removeEventListener('pointercancel', onPUp);
      for (const k in keys) keys[k] = false; pointers.clear();
    },
  };
  return spiel;
};

// ---------- Gemalter Hintergrund ----------
// Läuft langsamer mit als die Spielwelt (Tiefenwirkung). Das Bild wird abwechselnd gespiegelt
// aneinandergesetzt, damit keine Naht entsteht. Darüber und darunter: Himmel bzw. Wiese in passender Farbe.
const HG = { mitlauf: 0.25, hochmitlauf: 0.12, hoehe: 1.12 };
const hgBilder = {};
Pu.hintergrundBild = function (schluessel, beimLaden) {   // lädt das Bild eines Hintergrunds einmal
  const def = Pu.HINTERGRUENDE[schluessel]; if (!def || !def.bild) return null;
  if (!hgBilder[schluessel]) { hgBilder[schluessel] = bild(def.bild); }
  if (beimLaden && !hgBilder[schluessel].complete) hgBilder[schluessel].addEventListener('load', beimLaden, { once: true });
  return hgBilder[schluessel];
};
// zeichnet den gewählten Hintergrund; gibt false zurück, wenn stattdessen der einfache Himmel gezeichnet werden soll
Pu.zeichneHintergrund = function (ctx, VIEW_W, VIEW_H, cam, dy, schluessel) {
  const def = Pu.HINTERGRUENDE[schluessel || Pu.STD_HINTERGRUND], img = Pu.hintergrundBild(schluessel || Pu.STD_HINTERGRUND);
  if (!def || !img || !img.complete || !img.naturalWidth) return false;
  HG.himmel = def.himmel || '#7cc4ef'; HG.wiese = def.wiese || '#4a8a3a';
  const h = VIEW_H * HG.hoehe, w = h * img.naturalWidth / img.naturalHeight;
  const oy = -VIEW_H * 0.06 - (dy || 0) * HG.hochmitlauf;
  if (oy > 0) { ctx.fillStyle = HG.himmel; ctx.fillRect(0, 0, VIEW_W, oy + 2); }
  if (oy + h < VIEW_H) { ctx.fillStyle = HG.wiese; ctx.fillRect(0, oy + h - 2, VIEW_W, VIEW_H - oy - h + 2); }
  const versatz = cam * HG.mitlauf, start = Math.floor(versatz / w);
  for (let i = start; (i - start) * w - (versatz - start * w) < VIEW_W; i++) {
    const x = i * w - versatz;
    if (((i % 2) + 2) % 2 === 0) ctx.drawImage(img, x, oy, w, h);
    else { ctx.save(); ctx.translate(x + w, oy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w, h); ctx.restore(); }
  }
  return true;
};

// ---------- Himmel, Wolken und Hügel (auch vom Editor genutzt) ----------
Pu.zeichneHimmel = function (ctx, VIEW_W, VIEW_H, cam, T, clouds, WORLD_W, ohneHuegel, dy) {
  dy = dy || 0;   // wie weit die Kamera seit dem Start nach unten (+) oder oben (-) gewandert ist
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#7cc4ef'); g.addColorStop(1, '#d6f0ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (clouds) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    clouds.forEach(c => {
      const span = WORLD_W * 0.3 + VIEW_W + 300;
      const x = ((c.x + T * 12 - cam * 0.2) % span + span) % span - 200;
      const cy = c.y - dy * 0.15;
      ctx.beginPath(); [[0, 0, 34], [38, -12, 40], [78, 0, 32], [40, 10, 34]].forEach(([ox, oy, r]) => { ctx.moveTo(x + (ox + r) * c.s, cy + oy * c.s); ctx.arc(x + ox * c.s, cy + oy * c.s, r * c.s, 0, 7); });
      ctx.fill();
    });
  }
  if (ohneHuegel) return;
  [[0.3, '#a8dba0', 360, 90], [0.55, '#86c97f', 400, 60]].forEach(([p, col, base, amp]) => {
    const b = base - dy * p * 0.6;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, VIEW_H);
    for (let x = 0; x <= VIEW_W + 20; x += 20) { const wx = x + cam * p; ctx.lineTo(x, b - Math.sin(wx / 210) * amp * 0.5 - Math.sin(wx / 97) * amp * 0.2); }
    ctx.lineTo(VIEW_W, VIEW_H); ctx.fill();
  });
};
})(window.Puschel);
