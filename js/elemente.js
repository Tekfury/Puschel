// =====================================================================
//  Puschel – Bausteinkatalog
//  Jeder Baustein steht hier genau einmal: Name, Beschreibung, Größen,
//  wie er sich verhält und wie er gezeichnet wird.
//  Neue Bausteine einfach unten ergänzen – sie erscheinen dann
//  automatisch im Editor.
// =====================================================================
window.Puschel = window.Puschel || {};
(function (P) {
'use strict';

// Feste Maße der Spielwelt (in Spielpixeln)
const WELT = P.WELT = {
  hoehe: 540,      // sichtbare Höhe des Bildschirms (Spielpixel)
  boden: 460,      // übliche Bodenhöhe (für alte Levels)
  raster: 10,      // Einrasten im Editor
  stdHoehe: 1100,  // Höhe eines neuen Levels
};

// ---------- kleine Zeichenhelfer ----------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function stern(ctx, cx, cy, r, rot) {
  if (bereit(TEX.stern)) {                       // gemalter Stern mit Gesicht
    const img = TEX.stern.bild, d = r * 2.4;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot || 0);
    ctx.drawImage(img, -d / 2, -d / 2 * img.naturalHeight / img.naturalWidth, d, d * img.naturalHeight / img.naturalWidth);
    ctx.restore(); return;
  }
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot || 0); ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.48 : r;
    ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#e8a317'; ctx.stroke(); ctx.restore();
}
// Fahne am Holzstab. farbe: eine Farbe oder eine Liste (Streifen von oben nach unten).
// gross: Vergrößerung, spitze: 'knauf' oder 'stern', glanz: 0..1 leuchtet (Ziel erreicht)
function fahne(ctx, x, y, farbe, text, wehen, gross, spitze, glanz) {
  const k = gross || 1, H = 76, pw = 5, t = wehen || 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (glanz) {                                    // warmes Leuchten hinter der Fahne
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(22, -H + 14, 4, 22, -H + 14, 60);
    gl.addColorStop(0, `rgba(255,235,150,${0.45 * glanz})`); gl.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(22, -H + 14, 60, 0, 7); ctx.fill(); ctx.restore();
  }
  // Stab aus Holz
  const g = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
  g.addColorStop(0, '#8a5a32'); g.addColorStop(0.45, '#c99460'); g.addColorStop(1, '#6e4526');
  ctx.fillStyle = g; rr(ctx, -pw / 2, -H, pw, H + 2, 2); ctx.fill();
  ctx.strokeStyle = '#3e2614'; ctx.lineWidth = 1.4; ctx.stroke();
  // Stoff: weht in Wellen vom Stab weg
  const x0 = pw / 2 - 0.5, fw = 40, fh = 27, top = -H + 3, N = 14;
  const welle = u => Math.sin(t - u * 4.2) * 3.4 * u, kipp = u => Math.cos(t - u * 4.2);
  const form = () => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const u = i / N; ctx.lineTo(x0 + u * fw, top + welle(u)); }
    for (let i = N; i >= 0; i--) { const u = i / N; ctx.lineTo(x0 + u * fw, top + fh - u * 2 + welle(u)); }
    ctx.closePath();
  };
  const farben = Array.isArray(farbe) ? farbe : [farbe];
  form(); ctx.fillStyle = farben[0]; ctx.fill();
  ctx.save(); form(); ctx.clip();
  for (let b = 1; b < farben.length; b++) {       // Streifen folgen den Wellen
    const oben = v => top + (fh - v * 2) * b / farben.length + welle(v), unten = v => top + (fh - v * 2) * (b + 1) / farben.length + welle(v) + 0.6;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) ctx.lineTo(x0 + i / N * fw, oben(i / N));
    for (let i = N; i >= 0; i--) ctx.lineTo(x0 + i / N * fw, unten(i / N));
    ctx.closePath(); ctx.fillStyle = farben[b]; ctx.fill();
  }
  for (let i = 0; i < N; i++) {                   // Falten: Licht und Schatten
    const u = (i + 0.5) / N, kp = kipp(u) * u;
    ctx.fillStyle = kp > 0 ? `rgba(255,255,255,${0.22 * kp})` : `rgba(20,10,0,${-0.22 * kp})`;
    ctx.fillRect(x0 + i * fw / N - 0.3, top - 6, fw / N + 0.6, fh + 12);
  }
  const sg = ctx.createLinearGradient(0, top, 0, top + fh);
  sg.addColorStop(0, 'rgba(255,255,255,0.18)'); sg.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sg; ctx.fillRect(x0, top - 6, fw, fh + 12);
  if (bereit(TEX.fahnenStern)) {                  // aufgenähter Stern
    const u = 0.5, d = 16;
    ctx.drawImage(TEX.fahnenStern.bild, x0 + u * fw - d / 2, top + fh / 2 - u + welle(u) - d / 2, d, d);
  }
  ctx.restore();
  form(); ctx.strokeStyle = 'rgba(45,30,18,0.8)'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
  // Spitze: goldener Knauf oder ein kleiner Stern
  if (spitze === 'stern') stern(ctx, 0, -H - 7, 8.5, Math.sin(t * 0.5) * 0.25);
  else {
    const kg = ctx.createRadialGradient(-1.5, -H - 4, 0.5, 0, -H - 2, 5.5);
    kg.addColorStop(0, '#fff0b0'); kg.addColorStop(1, '#c98a1e');
    ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(0, -H - 2, 4.6, 0, 7); ctx.fill(); ctx.strokeStyle = '#3e2614'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.restore();
  if (text) {
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.strokeText(text, x, y + 5);
    ctx.fillStyle = '#29402e'; ctx.fillText(text, x, y + 5); ctx.textAlign = 'left';
  }
}
// Platzhalter-Symbol für Bausteine, die noch geplant sind
function geplant(farbe, symbol) {
  return function (ctx, e) {
    ctx.save(); ctx.globalAlpha *= 0.85;
    ctx.fillStyle = farbe; rr(ctx, e.x - 30, e.y - 60, 60, 60, 14); ctx.fill();
    ctx.translate(e.x, e.y - 30); symbol(ctx); ctx.restore();
  };
}
P.rr = rr; P.zeichneStern = stern;

// ---------- Kategorien in der Reihenfolge der Bausteinleiste ----------
P.KATEGORIEN = ['Gelände', 'Sammeln', 'Spiel', 'Verwandlung', 'Gegner', 'Gefahren', 'Deko', 'Winter'];

// =====================================================================
//  Die Bausteine
//  art:  'flaeche' (hat Breite/Höhe) oder 'punkt' (sitzt an einer Stelle)
//  ebene: 'hinten' (hinter Puschel, z. B. Deko), 'gelaende', 'vorn'
// =====================================================================
const E = P.ELEMENTE = {};

// =====================================================================
//  Gemalte Texturen (Erde und Grasrand, mit Kling gemalt)
// =====================================================================
const TEX = P.TEXTUREN = {
  erde: { quelle: 'bilder/erde.webp', mass: 0.5 },          // 512er Kachel → 256 Spielpixel
  gras: { quelle: 'bilder/gras_kante.webp', linie: 95, mass: 0.5 },   // linie = Laufkante im Bild (Bildpixel)
  stein: { quelle: 'bilder/stein.webp', mass: 0.47 },       // 512er Kachel → 240 Spielpixel
  kiste: { quelle: 'bilder/kiste.webp' },
  stern: { quelle: 'bilder/stern.webp' },
  baum: { quelle: 'bilder/baum.webp' },
  nestHinten: { quelle: 'bilder/nest_hinten.webp' },
  nestVorn: { quelle: 'bilder/nest_vorn.webp' },
  fahnenStern: { quelle: 'bilder/fahnen_stern.webp' },
  kaefer: { quelle: 'bilder/kaefer.webp' },
  igel: { quelle: 'bilder/igel.webp' },
  biene: { quelle: 'bilder/biene.webp' },
  schnecke: { quelle: 'bilder/schnecke.webp' },
  sprungpilz: { quelle: 'bilder/sprungpilz.webp' },
  kaeferVorn: { quelle: 'bilder/kaefer_vorn.webp' },
  igelVorn: { quelle: 'bilder/igel_vorn.webp' },
  bieneVorn: { quelle: 'bilder/biene_vorn.webp' },
  schneckeVorn: { quelle: 'bilder/schnecke_vorn.webp' },
  // ---- Winterwelt ----
  erdeWinter: { quelle: 'bilder/erde_winter.webp', mass: 0.5 },
  steinWinter: { quelle: 'bilder/stein_winter.webp', mass: 0.47 },
  schnee: { quelle: 'bilder/schnee_kante.webp', linie: 34, mass: 0.5 },   // Schneedecke statt Grasrand
  eisblock: { quelle: 'bilder/eisblock.webp' },
  tanne: { quelle: 'bilder/tanne.webp' },
  sprungpilzWinter: { quelle: 'bilder/sprungpilz_winter.webp' },
  hase: { quelle: 'bilder/hase.webp' },
  eule: { quelle: 'bilder/eule.webp' },
  fuchs: { quelle: 'bilder/fuchs.webp' },
  haseVorn: { quelle: 'bilder/hase_vorn.webp' },
  euleVorn: { quelle: 'bilder/eule_vorn.webp' },
  eule2: { quelle: 'bilder/eule_2.webp' }, eule3: { quelle: 'bilder/eule_3.webp' },            // Flügelschlag: Mitte, unten
  euleVorn2: { quelle: 'bilder/eule_vorn_2.webp' }, euleVorn3: { quelle: 'bilder/eule_vorn_3.webp' },
  fuchsVorn: { quelle: 'bilder/fuchs_vorn.webp' },
  muetzeVorn: { quelle: 'bilder/muetze_vorn.webp' },
  muetzeSeite: { quelle: 'bilder/muetze_seite.webp' },
};
const texWarten = [];
P.beiTexturen = fn => texWarten.push(fn);   // z. B. Editor: Katalog neu zeichnen, wenn alles geladen ist
(function laden() {
  if (typeof Image === 'undefined') return;
  let offen = 0;
  for (const k in TEX) {
    const t = TEX[k]; t.bild = new Image(); offen++;
    t.bild.onload = t.bild.onerror = () => { if (--offen === 0) texWarten.forEach(f => f()); };
    t.bild.src = t.quelle;
  }
})();
const bereit = t => t.bild && t.bild.complete && t.bild.naturalWidth > 0;
// Bild in Kacheln über eine Fläche legen – nur den sichtbaren Teil; die Kacheln hängen am Punkt (ox, oy)
function kacheln(ctx, img, ts, ox, oy, x0, x1, y0, y1) {
  const M = ctx.getTransform && ctx.getTransform();
  if (M && M.b === 0 && M.c === 0 && M.a > 0 && M.d > 0) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    x0 = Math.max(x0, -M.e / M.a); x1 = Math.min(x1, (cw - M.e) / M.a);
    y0 = Math.max(y0, -M.f / M.d); y1 = Math.min(y1, (ch - M.f) / M.d);
  }
  for (let ty = oy + Math.floor((y0 - oy) / ts) * ts; ty < y1; ty += ts)
    for (let tx = ox + Math.floor((x0 - ox) / ts) * ts; tx < x1; tx += ts)
      ctx.drawImage(img, tx, ty, ts + 0.5, ts + 0.5);
}
// Erdkörper: Form füllen, oben weicher Schatten unter dem Gras, unten dunkler, Umriss
function erdKoerper(ctx, form, x, w, y, unten, mitUnterkante) {
  ctx.save(); form(); ctx.clip();
  kacheln(ctx, TEX.erde.bild, TEX.erde.bild.naturalWidth * TEX.erde.mass, x, y, x - 4, x + w + 4, y - 2, unten + 2);   // Kacheln hängen am Element
  let g = ctx.createLinearGradient(0, y, 0, y + 46);
  g.addColorStop(0, 'rgba(35,18,6,0.55)'); g.addColorStop(1, 'rgba(35,18,6,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 4, y, w + 8, 46);
  if (mitUnterkante) {
    g = ctx.createLinearGradient(0, unten - 18, 0, unten);
    g.addColorStop(0, 'rgba(35,18,6,0)'); g.addColorStop(1, 'rgba(35,18,6,0.5)');
    ctx.fillStyle = g; ctx.fillRect(x - 4, unten - 18, w + 8, 18);
  }
  ctx.restore();
  form(); ctx.strokeStyle = '#3a2112'; ctx.lineWidth = 3; ctx.stroke();
}
// Grasrand von x0 bis x1, Laufkante bei y. Die Enden rollen sich rund ein.
const grasCache = new Map();
function grasKante(ctx, x0, x1, y, versatz, m) {   // versatz: wo im Muster der Streifen beginnt
  const t = TEX.gras, img = t.bild, BW = img.naturalWidth, BH = img.naturalHeight, L = t.linie;
  m = m || t.mass;
  const tw = BW * m, a = x0 - 7, b = x1 + 7;
  // fertigen Streifen einmal vorzeichnen und danach nur noch hinkopieren (schont das Tablet)
  if (typeof document !== 'undefined') {
    const ab = Math.round((((versatz || 0) % tw) + tw) % tw), key = t.quelle + '|' + ab + '|' + (b - a).toFixed(1) + '|' + m;
    let c = grasCache.get(key);
    if (!c) {
      const Q = 2;
      c = document.createElement('canvas');
      c.width = Math.ceil((b - a) * Q) + 2; c.height = Math.ceil(BH * m * Q) + 2;
      const g = c.getContext('2d'); g.setTransform(Q, 0, 0, Q, -ab * Q, 0);
      grasStreifen(g, img, ab, ab + (b - a), L * m, m, BH, L, tw);
      if (grasCache.size > 80) grasCache.clear();
      grasCache.set(key, c);
    }
    ctx.drawImage(c, a, y - L * m, c.width / 2, c.height / 2);
    return;
  }
  grasStreifen(ctx, img, a, b, y, m, BH, L, tw);
}
function grasStreifen(ctx, img, a, b, y, m, BH, L, tw) {
  const T = Math.min(30, (b - a) / 2);
  const stueck = (x, w, f) => {      // senkrechter Streifen ab x, Breite w, Höhe mal f
    let off = ((x % tw) + tw) % tw;
    while (w > 0.01) {
      const ww = Math.min(w, tw - off);
      ctx.drawImage(img, off / m, 0, ww / m, BH, x, y - L * m * f, ww + (f < 1 ? 0.6 : 0), BH * m * f);
      x += ww; w -= ww; off = 0;
    }
  };
  stueck(a + T, b - a - 2 * T, 1);
  const s = 0.75;
  for (let d = 0; d < T; d += s) {
    const u = (d + s / 2) / T, f = Math.sqrt(1 - (1 - u) * (1 - u));
    stueck(a + d, Math.min(s, T - d), f);
    stueck(b - d - Math.min(s, T - d), Math.min(s, T - d), f);
  }
}
P.grasKante = grasKante;

E.boden = {
  name: 'Boden', kategorie: 'Gelände', art: 'flaeche', ebene: 'gelaende',
  beschreibung: 'Fester Grund zum Laufen. Ohne eingestellte Dicke reicht er bis zum Levelboden; mit Dicke schwebt er – so entstehen Höhlen und Tunnel. An den Seiten kann Puschel hochklettern.',
  std: { w: 400 }, breite: [60, 20000], hoehe: [20, 5000], fest: true, kletterbar: true,
  rechteck: (e, H) => ({ x: e.x, y: e.y, w: e.w, h: e.h != null ? e.h : Math.max(20, (H || WELT.stdHoehe) - e.y) }),
  zeichnen(ctx, e, info) {
    const unten = e.h != null ? e.y + e.h : ((info && (info.unten || info.levelH)) || WELT.stdHoehe);
    if (bereit(TEX.erde) && bereit(TEX.gras)) {
      const r = e.h != null ? Math.min(16, e.h / 2) : 0;
      erdKoerper(ctx, () => rr(ctx, e.x, e.y, e.w, unten - e.y + (e.h != null ? 0 : 4), [8, 8, r, r]), e.x, e.w, e.y, unten, e.h != null);
      grasKante(ctx, e.x, e.x + e.w, e.y, e.x * 0.61);
      return;
    }
    ctx.fillStyle = '#9b6a43'; ctx.fillRect(e.x, e.y, e.w, unten - e.y);
    ctx.fillStyle = '#87593a';
    for (let yy = e.y + 50; yy < unten; yy += 60)
      for (let xx = e.x + ((yy / 60) % 2) * 40 + 20; xx < e.x + e.w - 10; xx += 90) { ctx.beginPath(); ctx.ellipse(xx, yy, 9, 5, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#6cc04a'; ctx.fillRect(e.x, e.y, e.w, 18);
    ctx.fillStyle = '#5aae3e'; ctx.fillRect(e.x, e.y + 14, e.w, 4);
    if (e.h != null) { ctx.fillStyle = '#7a5235'; ctx.fillRect(e.x, unten - 7, e.w, 7); }   // Unterkante (Tunneldecke)
  },
};

// Tempo-Stufen für bewegliche Plattformen (Spielpixel pro Sekunde im Durchschnitt)
P.TEMPO = [null, { v: 50, name: 'sehr langsam' }, { v: 80, name: 'langsam' }, { v: 120, name: 'mittel' }, { v: 170, name: 'schnell' }, { v: 230, name: 'sehr schnell' }];
// Wo eine bewegliche Plattform zur Zeit t steht (pendelt weich hin und her)
P.plattformVersatz = function (e, t) {
  if (!e.bewegung || e.bewegung === 'keine' || !e.strecke) return { dx: 0, dy: 0 };
  const v = (P.TEMPO[e.tempo || 3] || P.TEMPO[3]).v, periode = 2 * Math.abs(e.strecke) / v;
  const f = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / periode);
  return e.bewegung === 'senkrecht' ? { dx: 0, dy: e.strecke * f } : { dx: e.strecke * f, dy: 0 };
};

E.plattform = {
  name: 'Plattform', kategorie: 'Gelände', art: 'flaeche', ebene: 'gelaende',
  beschreibung: 'Schwebender Steg zum Draufspringen, zu dünn zum Klettern. Im Infofeld: von unten durchspringbar (↓ + Sprung lässt Puschel nach unten durchfallen) und beweglich machen: links ↔ rechts oder hoch ↕ runter, mit Strecke und Tempo.',
  std: { w: 170, h: 26, durch: true }, breite: [50, 1200], fest: true, kletterbar: false, durchMoeglich: true,
  rechteck: e => ({ x: e.x, y: e.y, w: e.w, h: 26 }),
  zeichnen(ctx, e, info) {
    if (bereit(TEX.erde) && bereit(TEX.gras)) {
      // Erdscholle mit runder Unterseite, darunter baumelnde Wurzeln
      const T = (info && info.T) || 0, H = 42, x = e.x, w = e.w;
      ctx.lineCap = 'round';
      const n = Math.max(2, Math.round(w / 70));
      // fester Zufall je Plattform – nur aus Werten, die sich beim Fahren nicht ändern
      const fest = e.bewegung === 'waagerecht' ? e.y : e.bewegung === 'senkrecht' ? e.x : e.x + e.y;
      const saat = fest * 0.37 + w * 1.7 + (e.strecke || 0) * 0.31 + (e.tempo || 0) * 5;
      for (let i = 0; i < n; i++) {
        const z = Math.abs(Math.sin((saat + i * 12.9898) * 43.758)) % 1;
        const wx = x + w * (i + 0.5) / n + (z - 0.5) * 24, len = 10 + z * 16;
        const sw = Math.sin(T * 1.6 + i * 2 + saat) * 2.5;   // sanftes Schaukeln im Wind
        const wurzel = (dick, farbe) => {
          ctx.strokeStyle = farbe; ctx.lineWidth = dick;
          ctx.beginPath(); ctx.moveTo(wx, e.y + H - 6);
          ctx.quadraticCurveTo(wx + sw - 4, e.y + H + len * 0.5, wx + sw * 1.6 + 3, e.y + H + len); ctx.stroke();
          if (z > 0.4) { ctx.lineWidth = dick * 0.55; ctx.beginPath(); ctx.moveTo(wx - 1, e.y + H + len * 0.4); ctx.quadraticCurveTo(wx - 5 + sw, e.y + H + len * 0.6, wx - 7 + sw, e.y + H + len * 0.75); ctx.stroke(); }
        };
        if (TEX.gras === TEX.schnee) eiszapfen(ctx, wx, e.y + H - 8, 6 + z * 5, 10 + len * 0.9, T, saat + i);   // Winter: Eiszapfen statt Wurzeln
        else { wurzel(4.6 - z, '#3a2112'); wurzel(2.6 - z, '#d6ad80'); }
      }
      erdKoerper(ctx, () => {
        ctx.beginPath(); ctx.moveTo(x, e.y);
        ctx.lineTo(x + w, e.y);
        const c = Math.min(30, w / 2);
        ctx.bezierCurveTo(x + w + 2, e.y + H * 0.7, x + w - c * 0.45, e.y + H, x + w - c, e.y + H);
        ctx.lineTo(x + c, e.y + H);
        ctx.bezierCurveTo(x + c * 0.45, e.y + H, x - 2, e.y + H * 0.7, x, e.y);
        ctx.closePath();
      }, x, w, e.y, e.y + H, true);
      grasKante(ctx, x, x + w, e.y, 37);
    } else {
      ctx.fillStyle = '#9b6a43'; rr(ctx, e.x, e.y, e.w, 26, 12); ctx.fill();
      ctx.fillStyle = '#6cc04a'; rr(ctx, e.x, e.y, e.w, 16, [12, 12, 4, 4]); ctx.fill();
    }
    if (info && info.editor && e.durch) {              // nur im Editor: kleine Pfeile nach oben = durchspringbar
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let px = e.x + 22; px < e.x + e.w - 12; px += Math.max(34, e.w / 5)) {
        ctx.beginPath(); ctx.moveTo(px, e.y + 52); ctx.lineTo(px, e.y + 38); ctx.moveTo(px - 5, e.y + 43); ctx.lineTo(px, e.y + 38); ctx.lineTo(px + 5, e.y + 43); ctx.stroke();
      }
      ctx.restore();
    }
    if (info && info.editor && e.bewegung && e.bewegung !== 'keine' && e.strecke) {   // nur im Editor: Pfeile zeigen, dass sie sich bewegt
      ctx.fillStyle = 'rgba(255,245,210,0.85)';
      const cx = e.x + e.w / 2, cy = e.y + 20;
      ctx.beginPath();
      if (e.bewegung === 'senkrecht') {
        ctx.moveTo(cx - 7, cy - 1); ctx.lineTo(cx, cy - 6); ctx.lineTo(cx + 7, cy - 1);
        ctx.moveTo(cx - 7, cy + 1); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx + 7, cy + 1);
      } else {
        ctx.moveTo(cx - 4, cy - 5); ctx.lineTo(cx - 12, cy); ctx.lineTo(cx - 4, cy + 5);
        ctx.moveTo(cx + 4, cy - 5); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx + 4, cy + 5);
      }
      ctx.fill();
    }
  },
};

E.wand = {
  name: 'Steinwand', kategorie: 'Gelände', art: 'flaeche', ebene: 'gelaende',
  beschreibung: 'Säule aus Stein mit Moos. Puschel kann sich daran schmiegen, hoch- und runterklettern, oben drüberklettern und sich abstoßen. Zwei Wände nah beieinander ergeben einen Kamin für Wandsprünge.',
  std: { w: 60, h: 290 }, breite: [30, 200], hoehe: [60, 560], fest: true, kletterbar: true, mitHoehe: true,
  rechteck: e => ({ x: e.x, y: e.y, w: e.w, h: e.h }),
  zeichnen(ctx, e) {
    if (bereit(TEX.stein) && bereit(TEX.gras)) {
      const x = e.x, y = e.y, w = e.w, h = e.h, r = Math.min(8, w / 4);
      ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip();
      kacheln(ctx, TEX.stein.bild, TEX.stein.bild.naturalWidth * TEX.stein.mass, x, y, x, x + w, y, y + h);
      const g = ctx.createLinearGradient(x, 0, x + w, 0);           // rund wie eine Säule
      g.addColorStop(0, 'rgba(35,30,25,0.38)'); g.addColorStop(Math.min(0.3, 14 / w), 'rgba(35,30,25,0)');
      g.addColorStop(Math.max(0.6, 1 - 18 / w), 'rgba(35,30,25,0)'); g.addColorStop(1, 'rgba(35,30,25,0.35)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      const s = ctx.createLinearGradient(0, y, 0, y + 30);          // Schatten unter dem Moos
      s.addColorStop(0, 'rgba(25,30,15,0.45)'); s.addColorStop(1, 'rgba(25,30,15,0)');
      ctx.fillStyle = s; ctx.fillRect(x, y, w, 30);
      ctx.restore();
      rr(ctx, x, y, w, h, r); ctx.strokeStyle = '#3b3833'; ctx.lineWidth = 2.5; ctx.stroke();
      grasKante(ctx, x + 2, x + w - 2, y, x * 0.3, 0.26);           // Moos und Gras oben drauf
      return;
    }
    const x = e.x;
    ctx.fillStyle = '#8f8a84'; rr(ctx, x, e.y, e.w, e.h, 8); ctx.fill();
    ctx.save(); rr(ctx, x, e.y, e.w, e.h, 8); ctx.clip();
    ctx.fillStyle = '#a39e97';
    for (let yy = e.y + 10, row = 0; yy < e.y + e.h; yy += 34, row++)
      for (let xx = x - (row % 2) * 18; xx < x + e.w; xx += 36) { rr(ctx, xx + 3, yy, 30, 28, 6); ctx.fill(); }
    ctx.fillStyle = '#6cc04a'; rr(ctx, x - 2, e.y, e.w + 4, 14, 7); ctx.fill();
    ctx.fillStyle = '#5aae3e';
    for (let yy = e.y + 40; yy < e.y + e.h - 20; yy += 70) {
      ctx.beginPath(); ctx.ellipse(x + 4, yy, 6, 14, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + e.w - 4, yy + 32, 6, 14, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  },
};

// Im Editor: kleines Schild unten rechts an der Kiste – Stern, +50 oder Schloss (bleibt ganz)
function kistenAbzeichen(ctx, e, T) {
  const r = 15, x = e.x + e.w - r - 4, y = e.y + e.h - r - 4;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  if (e.inhalt === 'stern') {
    ctx.fillStyle = '#ffc93c'; ctx.strokeStyle = '#d08a12'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const w = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? 4.6 : 11; ctx.lineTo(x + Math.cos(w) * rr2, y + Math.sin(w) * rr2); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (e.inhalt === 'punkte') {
    ctx.fillStyle = '#c77a00'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+50', x, y + 1);
  }
  if (e.ganz) {                                                      // Schloss: zerbricht nicht von unten
    const sx = e.inhalt ? x - 2 * r - 4 : x;
    if (e.inhalt) { ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, y, r, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.strokeStyle = '#6b6b6b'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(sx, y - 3, 4.5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#8a8a8a'; ctx.fillRect(sx - 7, y - 3, 14, 10);
  }
  ctx.restore();
}

E.holz = {
  name: 'Holzkiste', kategorie: 'Gelände', art: 'flaeche', ebene: 'gelaende', mitHoehe: true,
  beschreibung: 'Holzkiste: fest und nicht kletterbar. Springt Puschel von unten dagegen, zerbricht sie – heraus kommt, was im Infofeld unter „Inhalt“ steht (nichts, ein Stern oder 50 Punkte). Sterne in Kisten zählen zu den Sternen des Levels. Berührt sie der Feuer-Puschel, brennt sie ab, auch dann fällt der Inhalt heraus. Breite und Höhe frei ziehbar, z. B. als Tür oder Brettermauer (dann am besten „bleibt ganz“ wählen).',
  std: { w: 80, h: 80 }, breite: [30, 800], hoehe: [30, 800], fest: true, kletterbar: false, brennbar: true,
  rechteck: e => ({ x: e.x, y: e.y, w: e.w, h: e.h }),
  zeichnen(ctx, e, info) {
    if (e._weg) return;
    const T = (info && info.T) || 0, b = e._brand || 0;
    const aus = b > 0.88 ? Math.max(0.02, 1 - (b - 0.88) / 0.12) : 1;   // zum Schluss sackt sie in sich zusammen
    ctx.save();
    if (aus < 1) { const mx = e.x + e.w / 2, uy = e.y + e.h; ctx.translate(mx, uy); ctx.scale(0.8 + 0.2 * aus, aus); ctx.translate(-mx, -uy); }
    const gemalt = bereit(TEX.kiste);
    if (gemalt) {                                                      // gemalte Kiste(n): Ecken bleiben fest, der Rest dehnt sich
      const img = TEX.kiste.bild, S = img.naturalWidth, q = 64;
      let nx = 1, ny = 1;
      if (e.w > e.h * 1.4) nx = Math.round(e.w / e.h); else if (e.h > e.w * 1.4) ny = Math.round(e.h / e.w);
      const kw = e.w / nx, kh = e.h / ny, bd = Math.min(kw / 2, kh / 2, Math.max(8, Math.min(16, Math.min(kw, kh) * 0.125)));
      const sx = [0, q, S - q, S];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = e.x + i * kw, y = e.y + j * kh, dx = [x, x + bd, x + kw - bd, x + kw], dy = [y, y + bd, y + kh - bd, y + kh];
        for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++)
          ctx.drawImage(img, sx[a], sx[c], sx[a + 1] - sx[a], sx[c + 1] - sx[c], dx[a], dy[c], dx[a + 1] - dx[a] + 0.4, dy[c + 1] - dy[c] + 0.4);
      }
      if (b > 0) {                                                     // verkohlt, mit glühenden Ritzen
        ctx.save(); rr(ctx, e.x + 1, e.y + 1, e.w - 2, e.h - 2, 4); ctx.clip();
        ctx.fillStyle = `rgba(35,18,8,${Math.min(0.88, b * 1.1)})`; ctx.fillRect(e.x, e.y, e.w, e.h);
        if (b > 0.45) { ctx.strokeStyle = `rgba(255,110,30,${(b - 0.45) * 1.4 * (0.6 + 0.4 * Math.sin(T * 10))})`; ctx.lineWidth = 2;
          const fuge = Math.max(10, kh / 5.6);
          for (let j = 0; j < ny; j++) for (let y = e.y + j * kh + fuge * 1.2; y < e.y + (j + 1) * kh - fuge * 0.8; y += fuge) { ctx.beginPath(); ctx.moveTo(e.x + 6, y); ctx.lineTo(e.x + e.w - 6, y); ctx.stroke(); } }
        ctx.restore();
      }
    }
    // Bretter (ohne Bild)
    if (!gemalt) {
    ctx.fillStyle = '#b9834a'; rr(ctx, e.x, e.y, e.w, e.h, 5); ctx.fill();
    ctx.save(); rr(ctx, e.x, e.y, e.w, e.h, 5); ctx.clip();
    ctx.fillStyle = '#c99358';
    for (let y = e.y + 3; y < e.y + e.h; y += 26) ctx.fillRect(e.x, y, e.w, 9);
    ctx.strokeStyle = '#8f6136'; ctx.lineWidth = 2;
    for (let y = e.y + 26; y < e.y + e.h - 4; y += 26) { ctx.beginPath(); ctx.moveTo(e.x, y); ctx.lineTo(e.x + e.w, y); ctx.stroke(); }
    // Querstreben (ein X pro quadratischem Feld)
    const felder = Math.max(1, Math.round(e.w / Math.max(40, e.h))), fw = e.w / felder;
    ctx.strokeStyle = '#8d5f33'; ctx.lineWidth = Math.min(10, Math.max(5, e.h / 9)); ctx.lineCap = 'round';
    for (let i = 0; i < felder; i++) {
      const x0 = e.x + i * fw + 7, x1 = e.x + (i + 1) * fw - 7;
      ctx.beginPath(); ctx.moveTo(x0, e.y + 7); ctx.lineTo(x1, e.y + e.h - 7); ctx.moveTo(x1, e.y + 7); ctx.lineTo(x0, e.y + e.h - 7); ctx.stroke();
    }
    if (b > 0) {                                                       // verkohlt, mit glühenden Ritzen
      ctx.fillStyle = `rgba(35,18,8,${Math.min(0.88, b * 1.1)})`; ctx.fillRect(e.x, e.y, e.w, e.h);
      if (b > 0.45) { ctx.strokeStyle = `rgba(255,110,30,${(b - 0.45) * 1.4 * (0.6 + 0.4 * Math.sin(T * 10))})`; ctx.lineWidth = 2;
        for (let y = e.y + 26; y < e.y + e.h - 4; y += 26) { ctx.beginPath(); ctx.moveTo(e.x + 4, y); ctx.lineTo(e.x + e.w - 4, y); ctx.stroke(); } }
    }
    ctx.restore();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4; rr(ctx, e.x + 2, e.y + 2, e.w - 4, e.h - 4, 4); ctx.stroke();
    ctx.fillStyle = '#5c3d22';                                       // Nägel
    [[8, 8], [e.w - 8, 8], [8, e.h - 8], [e.w - 8, e.h - 8]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(e.x + dx, e.y + dy, 2.5, 0, 7); ctx.fill(); });
    }
    ctx.restore();
    if (info && info.editor && (e.inhalt || e.ganz)) kistenAbzeichen(ctx, e, T);   // nur im Editor: was drin ist
    // Flammen, solange sie brennt
    if (b > 0 && aus > 0) {
      const n = Math.max(2, Math.ceil(e.w / 20)), hoch = (16 + 26 * Math.min(1, b * 1.6)) * aus;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(e.x + e.w / 2, e.y + e.h / 2, 5, e.x + e.w / 2, e.y + e.h / 2, Math.max(e.w, e.h));
      gl.addColorStop(0, `rgba(255,150,50,${0.35 * aus})`); gl.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = gl; ctx.fillRect(e.x - e.w / 2, e.y - e.h / 2, e.w * 2, e.h * 2);
      ctx.restore();
      for (let i = 0; i < n; i++) {
        const fx = e.x + (i + 0.5) * e.w / n, fl = 0.65 + 0.35 * Math.sin(T * 13 + i * 1.9), h = hoch * fl, w = Math.min(22, e.w / n + 6);
        const g = ctx.createLinearGradient(0, e.y + 4, 0, e.y - h);
        g.addColorStop(0, '#ff6a1f'); g.addColorStop(0.5, '#ffa63a'); g.addColorStop(1, 'rgba(255,230,120,0.2)');
        ctx.fillStyle = g; ctx.globalAlpha = aus;
        ctx.beginPath(); ctx.moveTo(fx - w / 2, e.y + 6);
        ctx.quadraticCurveTo(fx - w / 2, e.y - h * 0.4, fx + Math.sin(T * 9 + i) * 4, e.y - h);
        ctx.quadraticCurveTo(fx + w / 2, e.y - h * 0.4, fx + w / 2, e.y + 6); ctx.fill();
        if (e.h > 50 && i % 2 === 0) {                                 // kleine Flammen an den Brettern
          const fy = e.y + e.h * (0.35 + 0.3 * ((i * 37) % 10) / 10), hh = h * 0.45;
          ctx.beginPath(); ctx.moveTo(fx - 7, fy); ctx.quadraticCurveTo(fx, fy - hh, fx + 7, fy); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  },
};

// ---------- Sprungpilz: federt Puschel hoch in die Luft ----------
const PILZ = P.PILZ = { breite: 96, hoehen: [null, 260, 380, 520], namen: [null, 'niedrig', 'mittel', 'hoch'] };   // Sprunghöhe in Spielpixeln
E.sprungpilz = {
  name: 'Sprungpilz', kategorie: 'Gelände', art: 'punkt', ebene: 'gelaende', aufBoden: true,
  beschreibung: 'Weicher Hüpfpilz: Wer von oben draufspringt, wird hoch in die Luft gefedert. Von der Seite ist er fest wie ein Hindernis – auch Gegner drehen an ihm um. Sprunghöhe im Infofeld (niedrig, mittel, hoch). Mit gedrückter Sprungtaste geht es noch ein Stück höher.',
  std: { kraft: 2 },
  grenzen: e => { const H = PILZ.breite * 1.01; return { x: e.x - PILZ.breite / 2, y: e.y - H, w: PILZ.breite, h: H + 4 }; },
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0, t = TEX.sprungpilz, W = PILZ.breite, H = W * (bereit(t) ? t.bild.naturalHeight / t.bild.naturalWidth : 1);
    const seit = e._boing != null ? T - e._boing : 9;
    const k = seit < 1.2 ? Math.exp(-seit * 5) * Math.cos(seit * 24) : 0;   // federt nach
    const sy = 1 - 0.28 * k, sx = 1 + 0.18 * k, atmen = 1 + Math.sin(T * 2.6 + e.x) * 0.015;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, W * 0.36 * sx, 5, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(e.x, e.y + 3); ctx.scale(sx / atmen, sy * atmen);
    if (bereit(t)) ctx.drawImage(t.bild, -W / 2, -H, W, H);
    else { ctx.fillStyle = '#e04aa8'; ctx.beginPath(); ctx.ellipse(0, -H * 0.7, W / 2, H * 0.3, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#f5ead6'; ctx.fillRect(-W * 0.2, -H * 0.7, W * 0.4, H * 0.7); }
    ctx.restore();
    if (info && info.editor) {                          // im Editor: wie hoch er federt
      const h = PILZ.hoehen[e.kraft || 2], top = e.y - H * 0.9;
      ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(224,74,168,0.7)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(e.x, top - 6); ctx.lineTo(e.x, top - h); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(224,74,168,0.85)'; ctx.beginPath(); ctx.moveTo(e.x - 8, top - h + 10); ctx.lineTo(e.x, top - h); ctx.lineTo(e.x + 8, top - h + 10); ctx.fill(); ctx.restore();
    }
  },
};

E.stern = {
  name: 'Stern', kategorie: 'Sammeln', art: 'punkt', ebene: 'vorn',
  beschreibung: 'Sammelstern. Oben links zählt das Spiel mit, wie viele man schon hat.',
  grenzen: e => ({ x: e.x - 24, y: e.y - 24, w: 48, h: 48 }),
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0;
    stern(ctx, e.x, e.y + Math.sin(T * 3 + e.x) * 6, 20 + Math.sin(T * 5 + e.x) * 1.5, Math.sin(T * 2 + e.x) * 0.3);
  },
};

E.todeszone = {
  name: 'Todeszone', kategorie: 'Gefahren', art: 'flaeche', ebene: 'vorn',
  beschreibung: 'Wer diese Fläche berührt, fällt hinein und startet am letzten Rücksetzpunkt neu. Als Abgrund sieht man dunklen Nebel. Unten in Schächte und Gruben legen!',
  std: { w: 240, h: 120, art: 'abgrund' }, breite: [40, 20000], hoehe: [20, 5000], mitHoehe: true,
  rechteck: e => ({ x: e.x, y: e.y, w: e.w, h: e.h }),
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0;
    // Abgrund: nach unten dunkler werdender Nebel mit ziehenden Schwaden
    const g = ctx.createLinearGradient(0, e.y, 0, e.y + e.h);
    g.addColorStop(0, 'rgba(40,24,60,0)'); g.addColorStop(0.35, 'rgba(40,24,60,0.55)'); g.addColorStop(1, 'rgba(18,10,30,0.95)');
    ctx.fillStyle = g; ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.save(); ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip();
    ctx.fillStyle = 'rgba(120,90,160,0.18)';
    for (let i = 0; i < Math.ceil(e.w / 70) + 1; i++) {
      const sx = e.x + ((i * 70 + T * 18 * (i % 2 ? 1 : -0.7)) % (e.w + 140) + e.w + 140) % (e.w + 140) - 70;
      ctx.beginPath(); ctx.ellipse(sx, e.y + e.h * (0.45 + 0.2 * Math.sin(i * 1.7 + T * 0.8)), 46, 12, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    if (info && info.editor) {
      ctx.save(); ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip();
      ctx.strokeStyle = 'rgba(220,40,40,0.45)'; ctx.lineWidth = 3;
      for (let k = -e.h; k < e.w; k += 18) { ctx.beginPath(); ctx.moveTo(e.x + k, e.y + e.h); ctx.lineTo(e.x + k + e.h, e.y); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(200,30,30,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]); ctx.strokeRect(e.x, e.y, e.w, e.h); ctx.setLineDash([]);
      if (e.w > 80 && e.h > 26) {
        ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
        ctx.fillText('Todeszone', e.x + 6, e.y + 5);
      }
    }
  },
};

E.start = {
  name: 'Start', kategorie: 'Spiel', art: 'punkt', ebene: 'vorn', einmalig: true, nurImEditor: true, aufBoden: true,
  beschreibung: 'Hier beginnt Puschel das Level. Es gibt ihn nur einmal – setzt man einen neuen, wandert der alte mit.',
  grenzen: e => ({ x: e.x - 24, y: e.y - 86, w: 72, h: 106 }),
  zeichnen(ctx, e, info) { fahne(ctx, e.x, e.y, '#4cbb5e', 'Start', ((info && info.T) || 0) * 4); },
};

E.rueckpunkt = {
  name: 'Rücksetzpunkt', kategorie: 'Spiel', art: 'punkt', ebene: 'vorn', aufBoden: true,
  beschreibung: 'Fahne zum Zwischenspeichern: Läuft Puschel daran vorbei, färbt sie sich gelb. Nach einem Sturz geht es dann hier weiter.',
  grenzen: e => ({ x: e.x - 20, y: e.y - 86, w: 72, h: 90 }),
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0;
    fahne(ctx, e.x, e.y, e._aktiv ? '#ffcf2e' : '#8fb0d6', info && info.editor ? 'Rücksetzpunkt' : '', T * 4 + e.x);
  },
};

E.ziel = {
  name: 'Ziel', kategorie: 'Spiel', art: 'punkt', ebene: 'vorn', einmalig: true, aufBoden: true,
  beschreibung: 'Zielfahne am Ende des Levels. Erreicht Puschel sie, ist das Level geschafft: Er jubelt, läuft rechts aus dem Bild, und die gesammelten Sterne werden gezählt. Es gibt sie nur einmal pro Level.',
  grenzen: e => ({ x: e.x - 30, y: e.y - 148, w: 112, h: 168 }),
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0, seit = e._erreicht != null ? T - e._erreicht : -1, jubel = seit >= 0 ? Math.max(0.35, Math.exp(-seit * 0.6)) : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + 1, 16, 4, 0, 0, 7); ctx.fill();
    fahne(ctx, e.x, e.y, ['#ff6b6b', '#ffb347', '#ffe066', '#7bd389', '#6fb7ff', '#b28dff'],
          info && info.editor ? 'Ziel' : '', T * (seit >= 0 ? 9 : 4) + e.x, 1.75, 'stern', jubel);
  },
};

// ---------- Feuer-Nest: Zweignest mit Glut und kleinen Feuer-Puscheln ----------
const MINIS = [ { dx: -62, s: 1.0, ph: 0.0 }, { dx: -38, s: 0.9, ph: 1.7, hoch: 5 }, { dx: 0, s: 0.82, ph: 3.1, hoch: 9 },
                { dx: 38, s: 0.92, ph: 4.4, hoch: 5 }, { dx: 62, s: 1.0, ph: 2.3 } ];
const zufall = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
function miniPuschel(ctx, x, boden, gr, T, ph, blickX, auf) {
  const B = P.BILDER; if (!B) return;
  const hp = Math.abs(Math.sin(T * (3.2 + 2.6 * auf) + ph)), y = boden - hp * (5 + 11 * auf);
  const land = hp < 0.2 ? (0.2 - hp) / 0.2 : 0;
  const sx = gr * (1 + 0.14 * land), sy = gr * (1 - 0.14 * land + 0.05 * hp);
  const zu = ((T * 0.6 + ph * 0.37) % 3.3) < 0.13;                   // jeder blinzelt zu seiner Zeit
  let seite = 0;                                                    // schaut zu Puschel, wenn er in der Nähe ist
  if (blickX !== undefined && Math.abs(blickX - x) > 14) seite = blickX > x ? 1 : -1;
  else if (((T * 0.33 + ph * 0.5) % 4) < 0.8) seite = Math.floor(T * 0.33 + ph) % 2 ? 1 : -1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(T * 6 + ph) * 0.05);
  if (seite) {
    const img = zu ? B.feuerSeiteBlinzeln : B.feuerSeite;
    if (img && img.complete && img.naturalWidth) { ctx.scale(seite * sx * 0.135, sy * 0.135); ctx.drawImage(img, -110.5, -285, 221, 288); }
  } else {
    const img = zu ? B.feuerBlinzeln : B.feuer, fw = 319 * 0.29, fh = 354 * 0.3027, ff = 351 * 0.3027 - 1;
    if (img && img.complete && img.naturalWidth) { ctx.scale(sx * 0.36, sy * 0.36); ctx.drawImage(img, -fw / 2, -ff, fw, fh); }
  }
  ctx.restore();
}
// teil: 'hinten' (Glühen, hinterer Rand, Glut, Mini-Puschel), 'vorn' (vorderer Rand), 'alles'
// Maße des gemalten Nests (Bild 560 × 338, Mulde um x 268): breite in Spielpixeln, sitz = Füße über dem Boden
const NEST = P.NEST = { breite: 210, flach: 0.8, sitz: 28, mini: 34, bildB: 560, bildH: 338, muldeX: 268 };   // mini: Füße der Mini-Puschel
function nestGemalt(ctx, e, info, teil) {
  const T = info.T || 0, n = info.nest || {}, auf = n.aufgeregt || 0;
  const s = NEST.breite / NEST.bildB, sy = s * NEST.flach, W = NEST.bildB * s, H = NEST.bildH * sy;
  const x0 = e.x - NEST.muldeX * s, y0 = e.y + 4 - H, cx = e.x, boden = e.y - NEST.mini;
  if (teil !== 'vorn') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(cx, e.y + 2, W * 0.42, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';           // warmes Glühen
    const a = 0.2 + 0.06 * Math.sin(T * 6.3) + 0.15 * auf, g = ctx.createRadialGradient(cx, boden - 20, 8, cx, boden - 20, 130);
    g.addColorStop(0, `rgba(255,160,60,${a})`); g.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, boden - 20, 130, 0, 7); ctx.fill(); ctx.restore();
    ctx.drawImage(TEX.nestHinten.bild, x0, y0, W, H);
    for (let i = 0; i < 10; i++) {                                    // Glut in der Mulde
      const gx = cx + (zufall(i + e.x) - 0.5) * W * 0.5, gy = y0 + (0.42 + 0.14 * zufall(i * 3.1 + e.x)) * H;
      ctx.fillStyle = `rgba(255,${120 + 60 * zufall(i * 7.7)},40,${0.55 + 0.45 * Math.sin(T * 5 + i * 1.3)})`;
      ctx.beginPath(); ctx.arc(gx, gy, 2.2 + 2 * zufall(i * 5.3), 0, 7); ctx.fill();
    }
    for (const m of MINIS) {                                          // Mini-Feuer-Puschel
      const dx = m.dx * 0.85, rueck = n.besetzt && Math.abs(dx) < 45 ? (dx === 0 ? 0 : Math.sign(dx) * 14) : 0;   // machen Platz
      miniPuschel(ctx, cx + dx + rueck, boden + 2 - (m.hoch || 0) * 0.6 - (n.besetzt && dx === 0 ? 14 : 0), m.s, T, m.ph,
                  n.spielerX !== undefined && Math.abs(n.spielerX - cx) < 260 ? n.spielerX : undefined, auf);
    }
  }
  if (teil !== 'hinten') ctx.drawImage(TEX.nestVorn.bild, x0, y0, W, H);
}
P.nestZeichnen = function (ctx, e, info, teil) {
  info = info || {}; teil = teil || 'alles';
  if (bereit(TEX.nestHinten) && bereit(TEX.nestVorn)) { nestGemalt(ctx, e, info, teil); return; }
  const T = info.T || 0, n = info.nest || {}, auf = n.aufgeregt || 0;
  const cx = e.x, by = e.y, rx = 82, ry = 20, cy = by - 16;
  if (teil !== 'vorn') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(cx, by + 1, rx + 6, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const a = 0.2 + 0.06 * Math.sin(T * 6.3) + 0.15 * auf, g = ctx.createRadialGradient(cx, cy - 14, 8, cx, cy - 14, 120);
    g.addColorStop(0, `rgba(255,160,60,${a})`); g.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy - 14, 120, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#6a4529'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill();          // Nestrand hinten
    ctx.fillStyle = '#2b1a10'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, rx - 14, ry - 8, 0, 0, 7); ctx.fill(); // Mulde
    for (let i = 0; i < 9; i++) {                                                                     // Glut
      const gx = cx + (zufall(i + e.x) - 0.5) * (rx * 1.4), gy = cy + 2 + (zufall(i * 3.1 + e.x) - 0.5) * 8;
      ctx.fillStyle = `rgba(255,${120 + 60 * zufall(i * 7.7)},40,${0.55 + 0.45 * Math.sin(T * 5 + i * 1.3)})`;
      ctx.beginPath(); ctx.arc(gx, gy, 2.5 + 2 * zufall(i * 5.3), 0, 7); ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {                                                                    // Zweige hinten
      const w = Math.PI + (i / 25) * Math.PI, px = cx + Math.cos(w) * rx * 0.96, py = cy + Math.sin(w) * ry * 0.9;
      const l = 14 + zufall(i + 1.3) * 16, wi = w + Math.PI / 2 + (zufall(i * 2.7) - 0.5) * 0.9;
      ctx.strokeStyle = i % 3 ? '#8b5e36' : '#5c3b22'; ctx.lineWidth = 3 + zufall(i * 4.1) * 2;
      ctx.beginPath(); ctx.moveTo(px - Math.cos(wi) * l / 2, py - Math.sin(wi) * l / 2); ctx.lineTo(px + Math.cos(wi) * l / 2, py + Math.sin(wi) * l / 2); ctx.stroke();
    }
    for (const m of MINIS) {                                                                         // Mini-Feuer-Puschel
      const rueck = n.besetzt && Math.abs(m.dx) < 50 ? (m.dx === 0 ? 0 : Math.sign(m.dx) * 16) : 0;  // machen Platz
      miniPuschel(ctx, cx + m.dx + rueck, cy + 6 - (m.hoch || 0) - (n.besetzt && m.dx === 0 ? 14 : 0), m.s, T, m.ph,
                  n.spielerX !== undefined && Math.abs(n.spielerX - cx) < 260 ? n.spielerX : undefined, auf);
    }
  }
  if (teil !== 'hinten') {                                                                            // Nestrand vorn
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7d5432'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx - 4, ry, 0, 0.04 * Math.PI, 0.96 * Math.PI); ctx.stroke();
    for (let i = 0; i < 30; i++) {
      const w = 0.03 * Math.PI + (i / 29) * 0.94 * Math.PI, px = cx + Math.cos(w) * (rx - 4), py = cy + Math.sin(w) * ry;
      const l = 16 + zufall(i * 1.9 + 7) * 18, wi = w + Math.PI / 2 + (zufall(i * 3.3 + 1) - 0.5) * 1.1;
      ctx.strokeStyle = i % 4 === 0 ? '#5a3a20' : i % 2 ? '#a87447' : '#8b5e36'; ctx.lineWidth = 3 + zufall(i * 5.7) * 2.5;
      ctx.beginPath(); ctx.moveTo(px - Math.cos(wi) * l / 2, py - Math.sin(wi) * l / 2); ctx.lineTo(px + Math.cos(wi) * l / 2, py + Math.sin(wi) * l / 2); ctx.stroke();
    }
    ctx.strokeStyle = '#6a4529'; ctx.lineWidth = 3;                                                     // abstehende Zweige
    [[-1, -0.3, 24], [1, -0.2, 26], [-1, 0.25, 18], [1, 0.3, 20]].forEach(([s, a, l]) => {
      const px = cx + s * (rx - 6), py = cy + 4; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + s * l * Math.cos(a), py + l * Math.sin(a)); ctx.stroke(); });
  }
};

E.station_feuer = {
  name: 'Feuer-Nest', kategorie: 'Verwandlung', art: 'punkt', ebene: 'vorn', aufBoden: true,   // vor Gras und Büschen
  beschreibung: 'Ein Nest voller kleiner Feuer-Puschel. Läuft der normale Puschel hinein, setzt er sich zu ihnen, fängt Feuer und wird zum Feuer-Puschel (Flammenstoß, Holz verbrennen). Zurück zum normalen Puschel: Taste S bzw. Tropfen-Knopf.',
  grenzen: e => ({ x: e.x - 112, y: e.y - 100, w: 224, h: 106 }),
  zeichnen(ctx, e, info) { P.nestZeichnen(ctx, e, info, 'alles'); },
};

E.baum = {
  name: 'Baum', kategorie: 'Deko', art: 'punkt', ebene: 'hinten', std: { h: 170 }, hoehe: [100, 260], aufBoden: true,
  beschreibung: 'Laubbaum zur Verzierung. Er wiegt sich im Wind und steht hinter Puschel – man kann nicht darauf stehen.',
  grenzen: e => { const H = (e.h || 170) * 1.35, W = H * 0.7; return { x: e.x - W / 2, y: e.y - H, w: W, h: H + 4 }; },
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0, h = e.h || 170, ph = e.x * 0.013;
    const sway = Math.sin(T * 1.6 + ph) * 0.04 + Math.sin(T * 2.7 + ph) * 0.015;
    if (bereit(TEX.baum)) {                                           // gemalter Baum: Krone wiegt sich, der Stamm steht fest
      const img = TEX.baum.bild, H = h * 1.35, W = H * img.naturalWidth / img.naturalHeight;
      ctx.save(); ctx.translate(e.x, e.y + 4); ctx.transform(1, 0, -sway * 0.8, 1, 0, 0);
      ctx.drawImage(img, -W / 2, -H, W, H); ctx.restore(); return;
    }
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(sway);
    ctx.fillStyle = '#8a5a35'; ctx.beginPath();
    ctx.moveTo(-14, 0); ctx.lineTo(-9, -h * 0.6); ctx.lineTo(9, -h * 0.6); ctx.lineTo(14, 0); ctx.fill();
    const blobs = [[0, -h, 62], [-48, -h * 0.78, 46], [48, -h * 0.8, 48], [-22, -h * 1.2, 44], [28, -h * 1.15, 42]];
    ctx.fillStyle = '#3f9a4b'; blobs.forEach(([bx, by, r]) => { ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#5cb860'; blobs.forEach(([bx, by, r]) => { ctx.beginPath(); ctx.arc(bx - r * 0.2, by - r * 0.25, r * 0.6, 0, 7); ctx.fill(); });
    ctx.restore();
  },
};

// ---------- geplante Bausteine (noch nicht spielbar) ----------
const planGrenzen = e => ({ x: e.x - 30, y: e.y - 60, w: 60, h: 60 });
const plan = (typ, name, kategorie, beschreibung, farbe, symbol) => {
  E[typ] = { name, kategorie, art: 'punkt', ebene: 'vorn', geplant: true, beschreibung, grenzen: planGrenzen, zeichnen: geplant(farbe, symbol) };
};
const weiss = ctx => { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; };
plan('station_wasser', 'Wasser-Station', 'Verwandlung', 'Kleine Wasser-Puschel planschen hier. Als Wasser-Puschel löscht man Feuer und fließt durch schmale Spalten.', '#3d8fe0', ctx => {
  weiss(ctx); ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(14, 2, 10, 10); ctx.arc(0, 8, 10, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(-14, 2, 0, -18); ctx.fill(); });
plan('station_erde', 'Erd-Station', 'Verwandlung', 'Kleine Erd-Puschel buddeln hier. Als Erd-Puschel gräbt man sich durch weichen Boden.', '#8a6236', ctx => {
  weiss(ctx); ctx.beginPath(); ctx.ellipse(0, 6, 18, 10, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(-18, 6, 36, 6); });

plan('erde', 'Weiche Erde', 'Gelände', 'Lockerer Boden. Ein Erd-Puschel kann sich hindurchgraben.', '#a0763f', ctx => {
  weiss(ctx); [[-8, -6], [6, -2], [-2, 8], [9, 9], [-10, 6]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }); });
plan('gitter', 'Gitter / Spalt', 'Gelände', 'Zu eng für Puschel. Nur ein Wasser-Puschel fließt hindurch.', '#7d8b99', ctx => {
  weiss(ctx); for (let i = -12; i <= 12; i += 8) { ctx.beginPath(); ctx.moveTo(i, -16); ctx.lineTo(i, 16); ctx.stroke(); } });
plan('feuer', 'Feuer', 'Gefahren', 'Brennt und tut weh. Ein Wasser-Puschel kann es löschen.', '#e0472f', ctx => {
  weiss(ctx); ctx.beginPath(); ctx.moveTo(-14, 14); ctx.quadraticCurveTo(-16, -4, -4, -18); ctx.quadraticCurveTo(-2, -4, 4, -8); ctx.quadraticCurveTo(16, 0, 14, 14); ctx.closePath(); ctx.fill(); });
// =====================================================================
//  Gegner: gemalte Tiere (Kling), Beine, Flügel und Bewegung kommen aus dem Code.
//  x/y = Mitte der Füße (Läufer) bzw. Mitte des Körpers (Biene). Bilder schauen nach rechts.
// =====================================================================
// punkte: so viele Punkte gibt es fürs Besiegen (Draufspringen)
const GEGNER = P.GEGNER = {
  kaefer:   { punkte: 50, name: 'Krabbelkäfer', breite: 72, tempo: 75, hit: [54, 34], laeufer: true, stampfbar: true, beine: 4,
              beschreibung: 'Krabbelt hin und her und dreht an Kanten und Wänden um. Draufspringen: er purzelt weg (+50 Punkte). Berühren: zurück zur letzten Fahne. Tempo im Infofeld.' },
  igel:     { punkte: 50, name: 'Stachel-Igel', breite: 84, tempo: 52, hit: [62, 42], laeufer: true, stampfbar: false,
              beschreibung: 'Läuft hin und her und dreht an Kanten und Wänden um. Achtung Stacheln: Draufspringen geht nicht – drüberspringen! Berühren: zurück zur letzten Fahne. Tempo im Infofeld.' },
  schnecke: { punkte: 50, name: 'Schnecke', breite: 80, tempo: 24, hit: [56, 38], laeufer: true, stampfbar: true, stampfToleranz: 34, stampfBreite: 16,   // leicht zu besiegen
              beschreibung: 'Kriecht ganz langsam hin und her. Draufspringen: sie purzelt weg (+50 Punkte). Berühren: zurück zur letzten Fahne. Tempo im Infofeld.' },
  biene:    { punkte: 50, name: 'Brummbiene', breite: 66, tempo: 0, hit: [48, 42], laeufer: false, stampfbar: true,
              beschreibung: 'Fliegt hin und her oder auf und ab – Strecke und Tempo im Infofeld, wie bei den Plattformen. Draufspringen: sie purzelt weg (+50 Punkte). Berühren: zurück zur letzten Fahne.' },
  // ---- Winterwelt ----
  hase:     { punkte: 50, name: 'Schneehase', breite: 70, tempo: 72, hit: [50, 46], laeufer: true, stampfbar: true,
              beschreibung: 'Hoppelt hin und her und dreht an Kanten und Wänden um. Draufspringen: er purzelt in den Schnee (+50 Punkte). Berühren: zurück zur letzten Fahne. Tempo im Infofeld.' },
  fuchs:    { punkte: 50, name: 'Fuchs', breite: 90, tempo: 58, hit: [64, 44], laeufer: true, stampfbar: false, sprung: true,
              beschreibung: 'Schnürt hin und her und macht ab und zu einen Mäuselsprung in den Schnee. Zu flink zum Draufspringen – drüberspringen! Berühren: zurück zur letzten Fahne. Tempo im Infofeld.' },
  eule:     { punkte: 50, name: 'Schneeeule', breite: 88, tempo: 0, hit: [56, 40], laeufer: false, stampfbar: true,
              beschreibung: 'Fliegt hin und her oder auf und ab – Strecke und Tempo im Infofeld. Draufspringen: sie purzelt weg (+50 Punkte). Berühren: zurück zur letzten Fahne.' },
};
// z: { phase, lauf (0..1), wende (-1..1, Blickrichtung mit Drehung), dreh (Purzeln), schatten }
P.zeichneGegner = function (ctx, typ, x, y, T, z) {
  const G = GEGNER[typ], t = TEX[typ]; z = z || {};
  if (!bereit(t)) { ctx.fillStyle = '#8e5bc2'; ctx.beginPath(); ctx.arc(x, y - 18, 18, 0, 7); ctx.fill(); return; }
  let img = t.bild; const W = G.breite, H = W * img.naturalHeight / img.naturalWidth;
  let schlag = 0;                                        // Eule: Flügelschlag oben – Mitte – unten – Mitte
  if (typ === 'eule') { schlag = [0, 1, 2, 1][Math.floor((T * 2.4 + x * 0.004) * 4) % 4]; const tf = TEX['eule' + (schlag ? schlag + 1 : '')]; if (schlag && bereit(tf)) img = tf.bild; }
  const ph = z.phase != null ? z.phase : T * 8, lauf = z.lauf != null ? z.lauf : 1, wende = z.wende != null ? z.wende : -1;
  ctx.save(); ctx.translate(x, y);
  if (z.schatten !== false && G.laeufer && !z.dreh) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(0, 2, W * 0.38, 4.5, 0, 0, 7); ctx.fill();
  }
  let bob = 0, rot = 0, sx = 1, sy = 1, hoch = 0;
  if (typ === 'kaefer') { bob = Math.abs(Math.sin(ph)) * 1.4 * lauf; rot = Math.sin(ph) * 0.025 * lauf; hoch = 4; }
  if (typ === 'igel') { bob = Math.abs(Math.sin(ph)) * 2.6 * lauf; rot = Math.sin(ph) * 0.055 * lauf; }
  if (typ === 'schnecke') { const k = Math.sin(ph); sx = 1 + 0.07 * k * lauf; sy = 1 - 0.05 * k * lauf; }
  if (typ === 'biene') { bob = Math.sin(T * 5 + x * 0.013) * 3; ctx.translate(0, H / 2); }
  if (typ === 'hase') {                                  // Hoppeln: runde Kippbewegung von den Hinterpfoten auf die Vorderpfoten und zurück
    const k = -Math.cos(ph * 0.5) * 0.15 * lauf;           // < 0: Nase hoch (auf den Hinterpfoten), > 0: Nase runter (auf den Vorderpfoten)
    const dreh = (wende >= 0 ? 1 : -1) * Math.min(1, Math.abs(wende) * 1.6);
    const px = (k < 0 ? -0.22 : 0.27) * W * dreh;           // Drehpunkt: die Pfote, die gerade am Boden bleibt
    ctx.translate(px, 0); ctx.rotate(k * dreh); ctx.translate(-px, 0);
    const lande = Math.pow(Math.max(0, Math.cos(ph * 0.5)), 6) * lauf;   // kurz einfedern beim Aufsetzen der Hinterpfoten
    sy = 1 - 0.04 * lande; sx = 1 + 0.03 * lande; }
  if (typ === 'fuchs') { bob = Math.abs(Math.sin(ph)) * 2 * lauf; rot = Math.sin(ph) * 0.03 * lauf;
    if (z.luft) { rot = Math.max(-0.5, Math.min(0.6, z.luft / 1100)) * (wende >= 0 ? 1 : -1); } }   // Mäuselsprung: Nase voran in den Schnee
  if (typ === 'eule') { bob = Math.sin(T * 3 + x * 0.013) * 4 + [0, 1.5, 3][schlag]; ctx.translate(0, H / 2); }   // beim Abschlag hebt sie sich ein wenig
  if (z.hop) {                                           // kleiner Hüpfer beim Umdrehen
    if (typ === 'schnecke') { sx *= 1 - 0.05 * z.hop; sy *= 1 + 0.06 * z.hop; }
    else { ctx.translate(0, -4 * z.hop); sy *= 1 + 0.05 * z.hop; sx *= 1 - 0.03 * z.hop; }
  }
  if (z.dreh) { ctx.translate(0, -H / 2); ctx.rotate(z.dreh); ctx.translate(0, H / 2); }
  ctx.rotate(rot);
  // Drehen über die Vorderansicht: Seitenbild wird schmal, Vorderbild blendet ein (wie bei Puschel)
  const sm = q => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
  const tvs = schlag ? TEX[typ + 'Vorn' + (schlag + 1)] : null, tv = tvs && bereit(tvs) ? tvs : TEX[typ + 'Vorn'], vornDa = bereit(tv), a = Math.min(1, Math.abs(wende)), sg = wende >= 0 ? 1 : -1;
  const seiteA = vornDa ? sm((a - 0.36) / 0.24) : 1, vornA = vornDa ? 1 - sm((seiteA - 0.8) / 0.2) : 0;   // kurzer Übergang: kein Doppelbild
  const alpha0 = ctx.globalAlpha;
  const fluegel = (vorne, fx, fy, kipp, spiegel) => {    // durchsichtige Flügel schlagen schnell
    const f = 0.25 + 0.75 * Math.abs(Math.sin(T * 34 + (vorne ? 0.6 : 0)));
    ctx.save(); ctx.translate(fx, fy); ctx.scale(spiegel || 1, 1); ctx.rotate(kipp); ctx.scale(1, f);
    ctx.fillStyle = vorne ? 'rgba(225,242,255,0.72)' : 'rgba(205,228,250,0.55)'; ctx.strokeStyle = 'rgba(80,105,135,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(-W * 0.1, -H * 0.18, W * 0.2, H * 0.2, 0.2, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  ctx.scale(sx, sy);
  if (vornA > 0.01) {                                    // Vorderansicht
    const FW = H * tv.bild.naturalWidth / tv.bild.naturalHeight * (0.84 + 0.16 * (1 - a));
    ctx.globalAlpha = alpha0 * vornA;
    if (typ === 'biene') [-1, 1].forEach(sei => {            // von vorn: zwei Flügel links und rechts hinter dem Körper
      const f = 0.3 + 0.7 * Math.abs(Math.sin(T * 34 + (sei > 0 ? 0.6 : 0)));
      ctx.save(); ctx.translate(sei * FW * 0.4, -H * 0.74 - bob); ctx.rotate(sei * 0.55); ctx.scale(f, 1);
      ctx.fillStyle = 'rgba(215,236,255,0.65)'; ctx.strokeStyle = 'rgba(80,105,135,0.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, -H * 0.12, W * 0.13, H * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    });
    if (typ === 'kaefer') {                              // Beinchen unter dem Panzer
      ctx.strokeStyle = '#2a1c1c'; ctx.lineCap = 'round'; ctx.lineWidth = 3;
      [-0.3, -0.12, 0.12, 0.3].forEach((p, i) => { const heb = Math.max(0, Math.cos(ph + i * Math.PI * 0.5)) * 2 * lauf;
        ctx.beginPath(); ctx.moveTo(FW * p, -hoch - 2); ctx.lineTo(FW * p * 1.08, -heb * 0.5); ctx.stroke(); });
    }
    ctx.drawImage(tv.bild, -FW / 2, -H - hoch - bob, FW, H);
  }
  if (seiteA > 0.01) {                                   // Seitenansicht (Bild schaut nach rechts)
    ctx.save(); ctx.globalAlpha = alpha0 * seiteA; ctx.scale(sg * (vornDa ? 0.45 + 0.55 * a : a), 1);
    if (typ === 'kaefer') {                              // kleine Beinchen trippeln abwechselnd
      ctx.strokeStyle = '#2a1c1c'; ctx.lineCap = 'round'; ctx.lineWidth = 3;
      [-0.3, -0.1, 0.1, 0.28].forEach((p, i) => {
        const st = Math.sin(ph + i * Math.PI * 0.5) * 3.2 * lauf, heb = Math.max(0, Math.cos(ph + i * Math.PI * 0.5)) * 2 * lauf;
        ctx.beginPath(); ctx.moveTo(W * p, -hoch - 4); ctx.lineTo(W * p + st, -heb); ctx.stroke();
      });
    }
    if (typ === 'biene') fluegel(false, -W * 0.1, -H * 0.86 - bob, -0.6);
    ctx.drawImage(img, -W / 2, -H - hoch - bob, W, H);
    if (typ === 'biene') fluegel(true, W * 0.02, -H * 0.86 - bob, -0.35);
    ctx.restore();
  }
  ctx.globalAlpha = alpha0;
  ctx.restore();
};
function gegnerBaustein(typ) {
  const G = GEGNER[typ];
  return {
    name: G.name, kategorie: 'Gegner', art: 'punkt', ebene: 'vorn', aufBoden: G.laeufer, gegner: true, beschreibung: G.beschreibung,
    std: G.laeufer ? {} : { bewegung: 'waagerecht', strecke: 200, tempo: 2 },
    grenzen: e => {
      const t = TEX[typ], H = G.breite * (bereit(t) ? t.bild.naturalHeight / t.bild.naturalWidth : 0.7) + 6;
      return G.laeufer ? { x: e.x - G.breite / 2, y: e.y - H, w: G.breite, h: H + 4 } : { x: e.x - G.breite / 2, y: e.y - H / 2 - 4, w: G.breite, h: H + 4 };
    },
    zeichnen(ctx, e, info) {
      const T = (info && info.T) || 0;
      P.zeichneGegner(ctx, typ, e.x, e.y, T, { phase: T * (typ === 'schnecke' ? 3 : 9), wende: e.richtung === 1 ? 1 : -1 });
    },
  };
}
E.kaefer = gegnerBaustein('kaefer');
E.igel = gegnerBaustein('igel');
E.schnecke = gegnerBaustein('schnecke');
E.biene = gegnerBaustein('biene');

// =====================================================================
//  Winterwelt: eigene Bausteine. Sie nutzen die Zeichen- und Spiellogik
//  der Sommer-Bausteine (wie = Vorbild), nur mit Winterbildern.
// =====================================================================
P.wie = e => { const d = E[e && e.typ ? e.typ : e]; return (d && d.wie) || (e && e.typ ? e.typ : e); };
P.istWinter = schluessel => /^winter_/.test(schluessel || '');
// Zeichnen mit ausgetauschten Bildern: z. B. Gras → Schnee, Erde → gefrorene Erde
function mitTex(tausch, fn) {
  const alt = {};
  for (const k in tausch) { alt[k] = TEX[k]; if (bereit(TEX[tausch[k]])) TEX[k] = TEX[tausch[k]]; }
  try { fn(); } finally { for (const k in alt) TEX[k] = alt[k]; }
}
function eiszapfen(ctx, x, y, w, h, T, saat) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(235,248,255,0.95)'); g.addColorStop(1, 'rgba(160,210,240,0.85)');
  ctx.fillStyle = g; ctx.strokeStyle = 'rgba(90,140,180,0.6)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x - w * 0.15, y + h * 0.6, x, y + h); ctx.quadraticCurveTo(x + w * 0.15, y + h * 0.6, x + w / 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  const glanz = 0.5 + 0.5 * Math.sin(T * 1.7 + saat * 3.1);              // kleines Funkeln
  ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * glanz})`; ctx.beginPath(); ctx.ellipse(x - w * 0.12, y + h * 0.3, w * 0.09, h * 0.18, 0, 0, 7); ctx.fill();
}
const schneeTex = { erde: 'erdeWinter', gras: 'schnee' };

E.schneeboden = Object.assign({}, E.boden, {
  name: 'Schneeboden', kategorie: 'Winter', wie: 'boden', schnee: true,
  beschreibung: 'Verschneiter Boden zum Laufen. Puschel hinterlässt Spuren und wirbelt Schnee auf. Ohne Dicke reicht er bis zum Levelboden, mit Dicke schwebt er. An den Seiten kann Puschel hochklettern.',
  zeichnen(ctx, e, info) { mitTex(schneeTex, () => E.boden.zeichnen(ctx, e, info)); },
});
E.schneeplattform = Object.assign({}, E.plattform, {
  name: 'Schnee-Plattform', kategorie: 'Winter', wie: 'plattform', schnee: true,
  beschreibung: 'Verschneiter schwebender Steg mit Eiszapfen. Im Infofeld: von unten durchspringbar und beweglich (links ↔ rechts oder hoch ↕ runter, mit Strecke und Tempo).',
  zeichnen(ctx, e, info) { mitTex(schneeTex, () => E.plattform.zeichnen(ctx, e, info)); },
});
E.schneewand = Object.assign({}, E.wand, {
  name: 'Verschneite Steinwand', kategorie: 'Winter', wie: 'wand',
  beschreibung: 'Steinsäule mit Schneehaube. Puschel kann daran hoch- und runterklettern und oben drüberklettern.',
  zeichnen(ctx, e, info) { mitTex({ gras: 'schnee', stein: 'steinWinter' }, () => E.wand.zeichnen(ctx, e, info)); },
});

// Eisfläche: glatt – Puschel rutscht. Darunter dunkles, gefrorenes Wasser.
E.eisflaeche = {
  name: 'Eisfläche', kategorie: 'Winter', art: 'flaeche', ebene: 'gelaende', wie: 'boden',
  beschreibung: 'Spiegelglattes Eis: Puschel rutscht und kommt nur langsam in Schwung und wieder zum Stehen. Ohne Dicke reicht es bis zum Levelboden (zugefrorener Teich), mit Dicke schwebt es als Eisscholle. Zum Klettern zu glatt.',
  std: { w: 300 }, breite: [60, 20000], hoehe: [20, 5000], fest: true, kletterbar: false, rutschig: true,
  rechteck: (e, H) => ({ x: e.x, y: e.y, w: e.w, h: e.h != null ? e.h : Math.max(20, (H || WELT.stdHoehe) - e.y) }),
  zeichnen(ctx, e, info) {
    const T = (info && info.T) || 0, unten = e.h != null ? e.y + e.h : ((info && (info.unten || info.levelH)) || WELT.stdHoehe);
    const x = e.x, w = e.w, y = e.y, dick = Math.min(26, unten - y);
    ctx.save(); rr(ctx, x, y, w, unten - y, e.h != null ? [10, 10, 12, 12] : [10, 10, 0, 0]); ctx.clip();
    // Wasser unter dem Eis
    let g = ctx.createLinearGradient(0, y, 0, unten);
    g.addColorStop(0, '#5f9cc6'); g.addColorStop(0.25, '#2f6c9a'); g.addColorStop(1, '#173f63');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, unten - y);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < Math.ceil(w / 90); i++) { const bx = x + i * 90 + ((T * 6 + i * 37) % 90); ctx.beginPath(); ctx.ellipse(bx, y + dick + 30 + (i % 3) * 22, 26, 4, 0, 0, 7); ctx.fill(); }
    // Eisschicht oben
    g = ctx.createLinearGradient(0, y, 0, y + dick);
    g.addColorStop(0, '#f2fbff'); g.addColorStop(0.35, '#c9e9f8'); g.addColorStop(1, 'rgba(150,205,235,0.85)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, dick);
    // Risse und Glanzstreifen (fest je Fläche, keine Zufallswerte pro Bild)
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < Math.max(1, Math.round(w / 140)); i++) {
      const z = Math.abs(Math.sin((x + i * 97.3) * 12.9898) * 43758.5453) % 1, rx = x + (i + 0.3 + z * 0.4) * w / Math.max(1, Math.round(w / 140));
      ctx.beginPath(); ctx.moveTo(rx, y + 3); ctx.lineTo(rx + 8 + z * 10, y + dick * 0.5); ctx.lineTo(rx + 2, y + dick - 3); ctx.moveTo(rx + 8 + z * 10, y + dick * 0.5); ctx.lineTo(rx + 20 + z * 8, y + dick * 0.35); ctx.stroke();
    }
    const glanz = ((T * 60) % (w + 300)) - 150;                       // Lichtreflex wandert langsam übers Eis
    g = ctx.createLinearGradient(x + glanz - 60, 0, x + glanz + 60, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y + 2, w, dick * 0.45);
    ctx.restore();
    rr(ctx, x, y, w, unten - y, e.h != null ? [10, 10, 12, 12] : [10, 10, 0, 0]); ctx.strokeStyle = 'rgba(70,120,160,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + w - 8, y + 2); ctx.stroke();
  },
};

// Eisblock: wie die Holzkiste (von unten zerbrechen, Inhalt einstellbar), aber durchsichtig – ein Stern darin schimmert durch
E.eisblock = Object.assign({}, E.holz, {
  name: 'Eisblock', kategorie: 'Winter', wie: 'holz', brennbar: false, eis: true,
  beschreibung: 'Durchsichtiger Eisblock: fest und nicht kletterbar. Springt Puschel von unten dagegen, zerspringt er – heraus kommt, was im Infofeld unter „Inhalt“ steht. Einen Stern darin sieht man schon von außen schimmern. Breite und Höhe frei ziehbar.',
  zeichnen(ctx, e, info) {
    if (e._weg) return;
    const T = (info && info.T) || 0, t = TEX.eisblock;
    let nx = 1, ny = 1;
    if (e.w > e.h * 1.4) nx = Math.round(e.w / e.h); else if (e.h > e.w * 1.4) ny = Math.round(e.h / e.w);
    const kw = e.w / nx, kh = e.h / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = e.x + i * kw, y = e.y + j * kh;
      if (e.inhalt === 'stern' && i === Math.floor((nx - 1) / 2) && j === Math.floor((ny - 1) / 2)) {   // eingefrorener Stern
        ctx.save(); ctx.globalAlpha = 0.9; stern(ctx, e.x + e.w / 2, e.y + e.h / 2 + Math.sin(T * 2 + e.x) * 1.5, Math.min(kw, kh) * 0.26, 0.15 * Math.sin(T * 1.3)); ctx.restore();
      } else if (e.inhalt === 'punkte' && i === Math.floor((nx - 1) / 2) && j === Math.floor((ny - 1) / 2)) {   // eingefrorenes Glitzern
        ctx.save(); ctx.fillStyle = '#ffd45c'; ctx.globalAlpha = 0.75;
        [[-0.12, -0.08, 1], [0.1, 0.06, 0.8], [-0.02, 0.14, 0.6]].forEach(([dx, dy, s], n) => {
          const cx = e.x + e.w / 2 + dx * kw, cy = e.y + e.h / 2 + dy * kh, r = Math.min(kw, kh) * 0.08 * s * (0.8 + 0.2 * Math.sin(T * 4 + n));
          ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.6); ctx.quadraticCurveTo(cx, cy, cx + r * 1.6, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + r * 1.6); ctx.quadraticCurveTo(cx, cy, cx - r * 1.6, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - r * 1.6); ctx.fill(); });
        ctx.restore();
      }
      ctx.save(); ctx.globalAlpha = 0.78;
      if (bereit(t)) ctx.drawImage(t.bild, x, y, kw + 0.4, kh + 0.4);
      else { ctx.fillStyle = 'rgba(170,220,245,0.8)'; rr(ctx, x, y, kw, kh, 6); ctx.fill(); }
      ctx.restore();
    }
    // Glanzstreifen und heller Rand
    ctx.save(); rr(ctx, e.x, e.y, e.w, e.h, 6); ctx.clip();
    const g = ctx.createLinearGradient(e.x, e.y, e.x + e.w, e.y + e.h), p = 0.5 + 0.5 * Math.sin(T * 0.8 + e.x * 0.01);
    g.addColorStop(Math.max(0, p - 0.12), 'rgba(255,255,255,0)'); g.addColorStop(p, 'rgba(255,255,255,0.35)'); g.addColorStop(Math.min(1, p + 0.12), 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(e.x, e.y, e.w, e.h); ctx.restore();
    ctx.strokeStyle = 'rgba(80,140,185,0.9)'; ctx.lineWidth = 2; rr(ctx, e.x + 1, e.y + 1, e.w - 2, e.h - 2, 6); ctx.stroke();
    if (info && info.editor && (e.inhalt || e.ganz)) kistenAbzeichen(ctx, e, T);
  },
});

E.tanne = Object.assign({}, E.baum, {
  name: 'Tanne', kategorie: 'Winter', wie: 'baum',
  beschreibung: 'Verschneite Tanne zur Verzierung. Sie wiegt sich im Wind und steht hinter Puschel.',
  zeichnen(ctx, e, info) { mitTex({ baum: 'tanne' }, () => E.baum.zeichnen(ctx, e, info)); },
});
E.schneepilz = Object.assign({}, E.sprungpilz, {
  name: 'Schnee-Sprungpilz', kategorie: 'Winter', wie: 'sprungpilz',
  beschreibung: 'Sprungpilz mit Schneehaube und Schal: federt Puschel hoch in die Luft. Von der Seite fest wie ein Hindernis. Sprunghöhe im Infofeld.',
  zeichnen(ctx, e, info) { mitTex({ sprungpilz: 'sprungpilzWinter' }, () => E.sprungpilz.zeichnen(ctx, e, info)); },
});
E.hase = Object.assign(gegnerBaustein('hase'), { kategorie: 'Winter' });
E.fuchs = Object.assign(gegnerBaustein('fuchs'), { kategorie: 'Winter' });
E.eule = Object.assign(gegnerBaustein('eule'), { kategorie: 'Winter' });

// ---------- Hilfsfunktionen für Spiel und Editor ----------
P.grenzen = function (e, H) {
  const d = E[e.typ]; if (!d) return { x: e.x, y: e.y, w: 10, h: 10 };
  if (d.grenzen) return d.grenzen(e);
  return d.rechteck(e, H);
};
P.neuesElement = function (typ, x, y) {
  const d = E[typ], e = { typ, x: Math.round(x), y: Math.round(y) };
  if (d.std) Object.assign(e, JSON.parse(JSON.stringify(d.std)));
  if (d.art === 'flaeche') { e.x = Math.round(x - e.w / 2); }
  if (P.wie(typ) === 'plattform') delete e.h;
  return e;
};
// Hintergründe, die man pro Level wählen kann. Neue einfach hier ergänzen.
// bild: gemaltes Bild (null = einfacher gezeichneter Himmel); himmel/wiese: Farben ober- und unterhalb des Bildes
P.HINTERGRUENDE = {
  wiese:        { name: 'Blumenwiese (gemalt)', bild: 'bilder/hintergrund_wiese.webp', himmel: '#5dacd4', wiese: '#3b6c29' },
  bachtal:      { name: 'Bachtal (gemalt)', bild: 'bilder/hintergrund_bachtal.webp', himmel: '#6db9dc', wiese: '#427729' },
  sonnenblumen: { name: 'Sonnenblumen-Hügel (gemalt)', bild: 'bilder/hintergrund_sonnenblumen.webp', himmel: '#f3a731', wiese: '#415f1f' },
  abendwiese:   { name: 'Abendwiese (gemalt)', bild: 'bilder/hintergrund_abendwiese.webp', himmel: '#d88995', wiese: '#414a31' },
  winter_wiese:        { name: 'Winterwiese (gemalt)', bild: 'bilder/hintergrund_winter_wiese.webp', himmel: '#abbcd4', wiese: '#c8d4e2' },
  winter_bachtal:      { name: 'Winter-Bachtal (gemalt)', bild: 'bilder/hintergrund_winter_bachtal.webp', himmel: '#aec6db', wiese: '#c4d2e0' },
  winter_sonnenblumen: { name: 'Verschneiter Hof (gemalt)', bild: 'bilder/hintergrund_winter_sonnenblumen.webp', himmel: '#ccc9cb', wiese: '#a9b6c2' },
  winter_abendwiese:   { name: 'Winterabend (gemalt)', bild: 'bilder/hintergrund_winter_abendwiese.webp', himmel: '#cc93b4', wiese: '#9aa0c0' },
  einfach:      { name: 'Einfach (gezeichnet)', bild: null },
};
P.STD_HINTERGRUND = 'wiese';

P.leeresLevel = function () {
  return { format: 2, name: 'Neues Level', breite: 2400, hoehe: WELT.stdHoehe, hintergrund: P.STD_HINTERGRUND, elemente: [
    { typ: 'boden', x: 0, y: 900, w: 2400 }, { typ: 'start', x: 200, y: 900 } ] };
};

// Prüft ein Level und stellt alte Levels (ohne Höhe) automatisch um.
// Format 1: feste Höhe, wer unter y = 900 fiel, war raus.
// Format 2: eigene Höhe, fester Rand ringsum, Todeszonen als Baustein.
P.levelVorbereiten = function (quelle) {
  if (!quelle || !Array.isArray(quelle.elemente) || typeof quelle.breite !== 'number') return null;
  const l = JSON.parse(JSON.stringify(quelle));
  if (!l.format || l.format < 2) {
    const OBEN = 240, ALT_UNTEN = 900;                       // oben Luft schaffen
    l.elemente.forEach(e => { e.y += OBEN; });
    l.hoehe = ALT_UNTEN + OBEN;
    // Lücken im Boden bekommen unten einen Abgrund – so spielt es sich wie vorher
    const boeden = l.elemente.filter(e => e.typ === 'boden').map(e => [e.x, e.x + e.w]).sort((a, b) => a[0] - b[0]);
    let x = 0; const luecken = [];
    for (const [a, b] of boeden) { if (a > x) luecken.push([x, a]); x = Math.max(x, b); }
    if (x < l.breite) luecken.push([x, l.breite]);
    for (const [a, b] of luecken) l.elemente.push({ typ: 'todeszone', x: a, y: l.hoehe - 120, w: b - a, h: 120, art: 'abgrund' });
    l.format = 2;
  }
  if (typeof l.hoehe !== 'number') l.hoehe = WELT.stdHoehe;
  if (!P.HINTERGRUENDE[l.hintergrund]) l.hintergrund = P.STD_HINTERGRUND;
  return l;
};
})(window.Puschel);
