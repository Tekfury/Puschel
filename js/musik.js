// =====================================================================
//  Puschel – Hintergrundmusik
//  Jede Musik ist eine nahtlose Schleife (am Takt geschnitten und weich
//  überblendet). Abgespielt wird mit Web Audio, damit es an der
//  Schleifenstelle keine Lücke gibt.
//  Jede Datei enthält vor und hinter der Schleife je 0,5 s derselben Musik.
//  So bleibt die Naht sauber, auch wenn ein MP3-Decoder den Klang ein paar
//  Millisekunden verschiebt.
//  Neue Musik: Datei in den Ordner musik/ und hier bei STUECKE eintragen
//  (samples = Länge der Schleife bei 44100 Hz), dann bei ZUORDNUNG.
// =====================================================================
(function (Pu) {
'use strict';

const VORLAUF = 0.5;             // Sekunden Musik vor der Schleife in jeder Datei
const STUECKE = {
  start:        { datei: 'musik/musik_start.mp3',        samples: 2256607 },
  wiese:        { datei: 'musik/musik_wiese.mp3',        samples: 3492998 },
  sonnenblumen: { datei: 'musik/musik_sonnenblumen.mp3', samples: 3527557 },
  winter_wiese: { datei: 'musik/musik_winter_wiese.mp3', samples: 1961508 },
  winter_hof:   { datei: 'musik/musik_winter_hof.mp3',   samples: 1638399 },
  winter_bach:  { datei: 'musik/musik_winter_bach.mp3',  samples: 2710258 },
  winter_abend: { datei: 'musik/musik_winter_abend.mp3', samples: 3887134 },
};
// Startbildschirm und Hintergründe → Musik. Fehlt ein Stück noch, läuft die Blumenwiese.
const ZUORDNUNG = { start: 'start', wiese: 'wiese', sonnenblumen: 'sonnenblumen', bachtal: 'bachtal', abendwiese: 'abendwiese',
  winter_wiese: 'winter_wiese', winter_bachtal: 'winter_bach', winter_sonnenblumen: 'winter_hof', winter_abendwiese: 'winter_abend' };
const ERSATZ = 'wiese';
const LAUTSTAERKE = 0.55;        // Musik leiser als die Geräusche beim Springen und Sammeln
const UEBERBLENDEN = 0.8;        // Sekunden beim Wechsel zwischen zwei Stücken
const SPEICHER = 'puschel-musik';

let ctx = null, haupt = null;
let wunsch = null;               // welches Stück gerade laufen soll
let laeuft = null;               // { name, quelle, gain }
let angehalten = false;          // Spielpause
let an = true;
try { an = localStorage.getItem(SPEICHER) !== 'aus'; } catch (_) {}
const puffer = new Map();        // name -> Promise<{ buffer, start, ende }>
const aenderungen = [];

function stueckFuer(schluessel) {
  const n = ZUORDNUNG[schluessel] || schluessel;
  return STUECKE[n] ? n : ERSATZ;
}

// Erst nach dem ersten Tippen darf ein Browser Ton abspielen
function bereit() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  haupt = ctx.createGain(); haupt.gain.value = LAUTSTAERKE; haupt.connect(ctx.destination);
  return true;
}

function laden(name) {
  if (puffer.has(name)) return puffer.get(name);
  const s = STUECKE[name];
  const p = fetch(s.datei).then(r => { if (!r.ok) throw new Error(s.datei + ' ' + r.status); return r.arrayBuffer(); })
    .then(daten => new Promise((ok, nein) => ctx.decodeAudioData(daten, ok, nein)))
    .then(buffer => {
      const start = Math.min(VORLAUF, buffer.duration / 4);
      const ende = Math.min(buffer.duration, start + s.samples / 44100);
      return { buffer, start, ende };
    });
  p.catch(() => puffer.delete(name));
  puffer.set(name, p);
  return p;
}

function ausblenden(st, zeit) {
  if (!st) return;
  const t = ctx.currentTime;
  try {
    st.gain.gain.cancelScheduledValues(t); st.gain.gain.setValueAtTime(st.gain.gain.value, t);
    st.gain.gain.linearRampToValueAtTime(0, t + zeit);
    st.quelle.stop(t + zeit + 0.05);
  } catch (_) {}
}

async function abspielen() {
  if (!an || !ctx || !wunsch) return;
  const name = stueckFuer(wunsch);
  if (laeuft && laeuft.name === name) return;
  const ziel = wunsch;
  let p;
  try { p = await laden(name); } catch (e) { console.warn('Musik konnte nicht geladen werden:', e); return; }
  if (!an || stueckFuer(wunsch) !== name || stueckFuer(ziel) !== name) return;   // inzwischen anders entschieden
  if (laeuft && laeuft.name === name) return;
  ausblenden(laeuft, UEBERBLENDEN);
  const quelle = ctx.createBufferSource(), gain = ctx.createGain();
  quelle.buffer = p.buffer; quelle.loop = true; quelle.loopStart = p.start; quelle.loopEnd = p.ende;
  quelle.connect(gain); gain.connect(haupt);
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + (laeuft ? UEBERBLENDEN : 0.4));
  quelle.start(t, p.start);
  laeuft = { name, quelle, gain };
  // nur das laufende Stück und die Startmusik im Speicher behalten
  for (const k of [...puffer.keys()]) if (k !== name && k !== 'start') puffer.delete(k);
}

const Musik = {
  // schluessel: 'start' oder der Hintergrund eines Levels
  spiele(schluessel) { wunsch = schluessel; abspielen(); },
  pause() { angehalten = true; if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
  fortsetzen() {
    angehalten = false;
    if (ctx && !document.hidden) ctx.resume().catch(() => {});
    abspielen();
  },
  get an() { return an; },
  umschalten() {
    an = !an;
    try { localStorage.setItem(SPEICHER, an ? 'an' : 'aus'); } catch (_) {}
    if (an) { if (bereit()) { if (!angehalten) ctx.resume().catch(() => {}); abspielen(); } }
    else if (ctx) { ausblenden(laeuft, 0.3); laeuft = null; }
    aenderungen.forEach(f => f(an));
  },
  beiAenderung(f) { aenderungen.push(f); },
  // nur für Tests
  get _zustand() { return { an, wunsch, laeuft: laeuft && laeuft.name, ctx: ctx && ctx.state, start: laeuft && laeuft.quelle.loopStart, ende: laeuft && laeuft.quelle.loopEnd }; },
};

// Erstes Tippen oder erste Taste: Ton freischalten und die gewünschte Musik starten
function erstesAntippen() {
  if (!bereit()) return;
  if (ctx.state !== 'running' && !angehalten) ctx.resume().catch(() => {});
  abspielen();
}
['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, erstesAntippen, { capture: true, passive: true }));

// Tablet weggelegt oder App gewechselt: Musik aus, beim Zurückkommen wieder an (außer in der Spielpause)
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (!angehalten) ctx.resume().catch(() => {});
});

Pu.Musik = Musik;
})(window.Puschel = window.Puschel || {});
