// =====================================================================
//  Puschel – Spielseite: Startbildschirm, Levelauswahl, Spiel mit Pause
//  Die Level kommen aus levels/alle_level.js (im Editor: „Fürs Spiel bereitstellen“).
//  Gibt es die Datei noch nicht, wird das Testlevel gespielt.
//  Fortschritt (geschafft, beste Sterne und Punkte) bleibt im Browser gespeichert.
// =====================================================================
(function (Pu) {
'use strict';
const $ = id => document.getElementById(id);
const M = Pu.Musik || { spiele() {}, pause() {}, fortsetzen() {}, umschalten() {}, beiAenderung() {}, an: false };
const eigene = Array.isArray(Pu.SPIEL_LEVELS) && Pu.SPIEL_LEVELS.length > 0;
const LEVELS = (eigene ? Pu.SPIEL_LEVELS : [Pu.TESTLEVEL]).map(l => Pu.levelVorbereiten(l)).filter(Boolean);

// ---------- Fortschritt ----------
const SPEICHER = 'puschel-fortschritt';
let fortschritt = {};
try { fortschritt = JSON.parse(localStorage.getItem(SPEICHER)) || {}; } catch (_) {}
const merken = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(fortschritt)); } catch (_) {} };
const schluessel = i => LEVELS[i].name || ('Level ' + (i + 1));
const stand = i => fortschritt[schluessel(i)] || {};
const frei = i => i === 0 || !!stand(i - 1).geschafft;                 // das nächste Level wird freigespielt
const sterneIn = l => l.elemente.filter(e => e.typ === 'stern' || (e.inhalt === 'stern' && Pu.wie(e) === 'holz')).length;   // auch Sterne in Kisten und Eisblöcken
const anzeigeName = (n, i) => (n || 'Level ' + (i + 1)).replace(/^\s*\d+[\s._-]*/, '') || ('Level ' + (i + 1));   // „01 Wiese“ → „Wiese“
const esc = t => String(t).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z]);

// ---------- Seiten ----------
function zeige(seite) { ['start', 'auswahl', 'spiel'].forEach(s => { $(s).hidden = s !== seite; }); }

$('btnLos').onclick = () => { baueAuswahl(); zeige('auswahl'); M.spiele('start'); };
$('btnZumStart').onclick = () => { zeige('start'); M.spiele('start'); };
$('btnVollbild').onclick = () => {
  const d = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => {});
};

function baueAuswahl() {
  const liste = $('levelListe'); liste.innerHTML = '';
  LEVELS.forEach((l, i) => {
    const f = stand(i), offen = frei(i), gesamt = sterneIn(l), b = document.createElement('button');
    b.className = 'karte' + (offen ? '' : ' zu') + (f.geschafft ? ' geschafft' : '') + (Pu.istWinter && Pu.istWinter(l.hintergrund) ? ' winter' : '');
    let sterne = '';
    if (gesamt && gesamt <= 6) for (let k = 0; k < gesamt; k++) sterne += `<img src="bilder/stern.webp" alt="" class="${k < (f.sterne || 0) ? '' : 'leer'}">`;
    else if (gesamt) sterne = `<img src="bilder/stern.webp" alt="">&nbsp;${f.sterne || 0} / ${gesamt}`;
    b.innerHTML = `<span class="nr">${offen ? i + 1 : '🔒'}</span><span class="name">${esc(anzeigeName(l.name, i))}</span>` +
      `<span class="sterne">${sterne}</span>` + (f.punkte ? `<span class="punkte">${f.punkte} Punkte</span>` : '');
    if (offen) b.onclick = () => starte(i); else b.disabled = true;
    liste.appendChild(b);
  });
  $('hinweis').hidden = eigene;
  $('hinweis').textContent = 'Noch keine eigenen Level: Im Editor die Level speichern und dann „Fürs Spiel bereitstellen“ drücken. Bis dahin gibt es hier das Testlevel.';
}

// ---------- Spiel ----------
let spiel = null, aktuell = 0;
function starte(i) {
  if (spiel) spiel.stop();
  aktuell = i; zeige('spiel'); $('pause').hidden = true;
  const level = JSON.parse(JSON.stringify(LEVELS[i]));                // frische Kopie: Kisten, Sterne usw. wieder da
  spiel = Pu.erstelleSpiel($('spielflaeche'), level, {
    nochmal: () => starte(i),
    weiter: i + 1 < LEVELS.length ? () => starte(i + 1) : null,
    zurueck: zurAuswahl, zurueckText: '☰  Levels',
    geschafft: r => {
      const alt = stand(i);
      fortschritt[schluessel(i)] = { geschafft: true, sterne: Math.max(alt.sterne || 0, r.sterne), gesamt: r.gesamt, punkte: Math.max(alt.punkte || 0, r.punkte) };
      merken();
    },
  });
  spiel.start();
  M.spiele(level.hintergrund || 'wiese'); M.fortsetzen();
  window.__spiel = spiel;
}
function zurAuswahl() { if (spiel) { spiel.stop(); spiel = null; } $('pause').hidden = true; baueAuswahl(); zeige('auswahl'); M.spiele('start'); M.fortsetzen(); }
function pause() {
  if (!spiel || spiel.ende || !$('pause').hidden) return;
  spiel.stop(); $('pause').hidden = false; M.pause();
}
function weiterSpielen() { if (!spiel) return; $('pause').hidden = true; spiel.start(); M.fortsetzen(); }

// ---------- Musik an/aus ----------
function musikKnoepfe() {
  const an = M.an;
  $('btnMusik').textContent = an ? '🔊' : '🔇'; $('btnMusik').title = an ? 'Musik aus' : 'Musik an';
  $('btnMusikPause').textContent = an ? '🔊 Musik ist an' : '🔇 Musik ist aus';
  $('btnMusikPause').classList.toggle('aus', !an);
}
$('btnMusik').onclick = () => M.umschalten();
$('btnMusikPause').onclick = () => M.umschalten();
M.beiAenderung(musikKnoepfe); musikKnoepfe();
M.spiele('start');                                  // startet nach dem ersten Antippen

$('btnPause').onclick = pause;
$('btnWeiterSpielen').onclick = weiterSpielen;
$('btnNeuStart').onclick = () => starte(aktuell);
$('btnZuLevels').onclick = zurAuswahl;
addEventListener('keydown', e => {
  if (e.code !== 'Escape' || $('spiel').hidden) return;
  e.preventDefault();
  if ($('pause').hidden) pause(); else weiterSpielen();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });   // Tablet weggelegt: automatisch Pause

window.__app = { LEVELS, get fortschritt() { return fortschritt; }, starte, zurAuswahl };
})(window.Puschel);
