'use strict';
{
const GOLIOTS = [
  ['01', 'My name is Gwen, Gwen Bond', 'Gwenaëlle'],
  ['02', 'Tout feu tout flamme', 'Jean Baptiste'],
  ['03', 'Comme une vieille chaussette', 'Sophie'],
  ['04', 'Lune, miel, & Boillot ne font pas bon ménage', 'Quentin'],
  ['05', 'La terrible histoire des pepitos disparus', 'Marion'],
  ['06', 'Vous tous, saints et saintes de Dieu', 'Armance'],
  ['07', 'Dépaysemment de proximité', 'Pierre & Gersende'],
  ['08', 'Tentative de méfaits involontaire', 'Bénédicte'],
  ['09', 'Un vélo au bout du rouleau', 'Alban'],
  ['10', 'Chasse au trésor à Napolii', 'Bénédicte'],
  ['11', 'Mais où ont-ils appris à négocier ?', 'A, JC & A'],
  ['12', 'Blocus à l’aéroport', 'Théo'],
  ['13', 'L’habit ne fait pas le prêtre', 'Quitterie'],
  ['HS', 'Une collection… atypique', 'les Boillot J, hors-série']
].map(([id, titre, par]) => ({ id, titre, par: 'par ' + par }));

const $ = (id) => document.getElementById(id);
const tous = (sel) => document.querySelectorAll(sel);
const el = (tag, attrs = {}, ...enfants) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === 'onclick' ? n.addEventListener('click', v) : n.setAttribute(k, v);
  n.append(...enfants);
  return n;
};
const COEUR = 'M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.5a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.3-8.5 11.3Z';
const ETOILE = 'm12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8L12 3Z';
const icone = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p);
  return s;
};

/* Ce que ce navigateur retient : son identifiant secret (un bulletin par appareil), le nom choisi, les Goliots lus. */
let memoire = { nom: '', lus: [] };
try { memoire = { ...memoire, ...JSON.parse(localStorage.getItem('goliots-2026') || '{}') }; } catch {}
const retenir = () => { try { localStorage.setItem('goliots-2026', JSON.stringify(memoire)); } catch {} };
const cle = (nom) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
if (!memoire.appareil) {
  const avant = memoire.cles || {};   // première version du site : une clé par nom
  memoire.appareil = avant[cle(memoire.nom)] || Object.values(avant)[0]
    || [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  delete memoire.cles;
  retenir();
}
const appareil = memoire.appareil;

let moi = null;          // { nom, jaime: Set, superVote, clos }
let courant = 0, etat = '';

/* text/plain : évite la vérification CORS préalable, qu'Apps Script ne sait pas traiter. */
async function appeler(corps) {
  const stop = new AbortController(), minuterie = setTimeout(() => stop.abort(), 30000);
  try {
    const r = await fetch(window.GOLIOTS_API, { method: 'POST', credentials: 'omit', signal: stop.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps) });
    return await r.json();
  } finally { clearTimeout(minuterie); }
}

/* Entrée */
const MESSAGES = {
  nom: 'Écris un nom ou un surnom pour commencer.',
  pris: 'Ce nom est déjà pris, choisis-en un autre. Si c’est toi, continue sur l’appareil où tu as commencé.',
  inconnu: 'Ton bulletin a été remis à zéro. Choisis un nom pour recommencer.',
  technique: 'La connexion n’a pas abouti. Réessaie dans un instant.'
};
function aide(code) {
  $('aide').textContent = MESSAGES[code];
  $('aide').classList.add('alerte');
}
async function entrer(nom, retour) {
  nom = nom.replace(/\s+/g, ' ').trim();
  if (!nom) return aide('nom');
  $('entrer').disabled = true; $('entrer').textContent = 'Un instant…';
  let r;
  try { r = await appeler({ action: retour ? 'reprendre' : 'ouvrir', nom, appareil }); } catch { r = { erreur: 'technique' }; }
  $('entrer').disabled = false; $('entrer').textContent = 'Lire et voter';
  if (r.erreur === 'inconnu') return recommencer();
  if (!r.ok) return aide(r.erreur in MESSAGES ? r.erreur : 'technique');
  memoire.nom = r.nom; retenir();
  moi = { nom: r.nom, jaime: new Set(r.jaime), superVote: r.superVote, clos: r.clos };
  moi.jaime.delete(moi.superVote);
  etat = '';
  router();
  if (!memoire.vu && !moi.clos) expliquer();
}
/* La ligne a été supprimée dans le Sheet : on peut choisir un nouveau nom. */
function recommencer() {
  moi = null; aEnvoyer = false; memoire.nom = ''; retenir();
  $('nom').value = ''; $('nom').readOnly = false;
  aide('inconnu'); router();
}
$('entree').addEventListener('submit', (e) => { e.preventDefault(); entrer($('nom').value, !!memoire.nom); });

/* Enregistrement : un seul envoi à la fois, toujours le dernier état. */
let attente = null, enCours = false, aEnvoyer = false;
function modifier(f) {
  if (moi.clos) return;
  f(); aEnvoyer = true; etat = 'Enregistrement…'; dessiner();
  clearTimeout(attente); attente = setTimeout(envoyer, 600);
}
async function envoyer() {
  if (enCours || !aEnvoyer || !moi) return;
  enCours = true; aEnvoyer = false;
  const qui = moi;
  let r;
  try {
    r = await appeler({ action: 'voter', nom: qui.nom, appareil, jaime: [...qui.jaime], superVote: qui.superVote });
  } catch { r = { erreur: 'technique' }; }
  enCours = false;
  if (qui !== moi) return;
  if (r.ok) etat = aEnvoyer ? 'Enregistrement…' : 'Votes enregistrés';
  else if (r.erreur === 'clos') { moi.clos = true; etat = ''; aEnvoyer = false; ouvrirDeNouveau(); }
  else if (r.erreur === 'inconnu') return recommencer();
  else { aEnvoyer = true; etat = 'Pas de réseau, nouvel essai…'; setTimeout(envoyer, 5000); }
  dessiner();
  if (aEnvoyer && r.ok) envoyer();
}
/* Clôture pendant la visite : on réaffiche ce qui a vraiment été compté. */
async function ouvrirDeNouveau() {
  try {
    const r = await appeler({ action: 'reprendre', nom: moi.nom, appareil });
    if (r.ok) { moi.jaime = new Set(r.jaime); moi.superVote = r.superVote; dessiner(); }
  } catch {}
}
addEventListener('online', envoyer);
addEventListener('beforeunload', (e) => { if (aEnvoyer || enCours) e.preventDefault(); });

/* Affichage */
/* Un Goliot reçoit un « J'aime » ou le super vote, jamais les deux. */
const basculerJaime = (g) => modifier(() => {
  if (moi.jaime.delete(g.id)) return;
  moi.jaime.add(g.id);
  if (moi.superVote === g.id) moi.superVote = null;
});
const basculerSuper = (g) => modifier(() => {
  moi.superVote = moi.superVote === g.id ? null : g.id;
  moi.jaime.delete(moi.superVote);
});
function boutons(g, texte) {
  const j = el('button', { type: 'button', class: 'vote jaime', 'data-j': g.id, onclick: () => basculerJaime(g) }, icone(COEUR));
  const s = el('button', { type: 'button', class: 'vote super', 'data-s': g.id, onclick: () => basculerSuper(g) }, icone(ETOILE));
  if (texte) { j.append('J’aime'); s.append('Super vote'); }
  else { j.setAttribute('aria-label', 'J’aime « ' + g.titre + ' »'); s.setAttribute('aria-label', 'Super vote pour « ' + g.titre + ' »'); }
  return [j, s];
}
$('grille').append(...GOLIOTS.map((g) => el('article', {},
  el('button', { type: 'button', class: 'une', 'data-une': g.id, 'aria-label': 'Lire « ' + g.titre + ' »', onclick: () => { location.hash = 'lire-' + g.id; } },
    el('span', { class: 'cadre' }, el('img', { src: 'img/mini-' + g.id + '.jpg', alt: '', loading: 'lazy', width: 1131, height: 1600 }))),
  el('div', { class: 'titres' }, el('h2', {}, g.titre), el('p', { class: 'par' }, g.par)),
  el('div', { class: 'duo' }, ...boutons(g)))));

function dessiner() {
  if (!moi) return;
  const n = moi.jaime.size, elu = GOLIOTS.find((g) => g.id === moi.superVote);
  tous('.prenom').forEach((x) => { x.textContent = moi.nom; });
  tous('.nb').forEach((x) => { x.textContent = n ? n + ' « J’aime »' : 'Aucun « J’aime » pour l’instant'; });
  $('galerie').querySelector('.etat').textContent = moi.clos ? 'Votes clos' : etat || (elu ? 'Super vote utilisé' : 'Super vote à placer');
  $('bulletin').querySelector('.etat').textContent = moi.clos ? 'Les votes sont clos. Voici ton bulletin final.'
    : etat && etat !== 'Votes enregistrés' ? etat : 'Enregistré au fur et à mesure. Tu peux tout changer jusqu’au 25\u00a0décembre.';
  if (moi.clos) document.querySelector('.consigne').textContent = 'Les votes sont clos, mais tu peux encore tout relire.';
  tous('[data-j]').forEach((b) => { b.setAttribute('aria-pressed', moi.jaime.has(b.dataset.j)); b.disabled = moi.clos; });
  tous('[data-s]').forEach((b) => { b.setAttribute('aria-pressed', moi.superVote === b.dataset.s); b.disabled = moi.clos; });
  tous('[data-une]').forEach((b) => {
    const g = GOLIOTS.find((x) => x.id === b.dataset.une), lu = memoire.lus.includes(g.id);
    b.classList.toggle('elu', moi.superVote === g.id);
    b.classList.toggle('lu', lu);
    b.setAttribute('aria-label', (lu ? 'Relire « ' : 'Lire « ') + g.titre + ' »' + (lu ? ', déjà lu' : ''));
  });
  const lus = memoire.lus.length;
  $('lus').textContent = lus === GOLIOTS.length ? 'Tout est lu, bravo !' : lus + (lus > 1 ? ' lus' : ' lu') + ' sur ' + GOLIOTS.length;
  $('monsuper').replaceChildren(...(elu
    ? [el('img', { src: 'img/mini-' + elu.id + '.jpg', alt: '', width: 1131, height: 1600 }), el('div', {}, el('h3', {}, elu.titre), el('p', {}, elu.par))]
    : [el('p', {}, moi.clos ? 'Tu ne l’as pas utilisé.' : 'Pas encore utilisé : touche l’étoile sous ton Goliot préféré.')]));
  $('mesjaime').replaceChildren(...GOLIOTS.filter((g) => moi.jaime.has(g.id)).map((g) => {
    const l = el('div', { class: 'ligne' }, el('img', { src: 'img/mini-' + g.id + '.jpg', alt: '', width: 1131, height: 1600 }),
      el('div', {}, el('h3', {}, g.titre), el('p', {}, g.par)));
    if (!moi.clos) l.append(el('button', { type: 'button', 'aria-label': 'Retirer « ' + g.titre + ' »', onclick: () => basculerJaime(g) }, icone(COEUR)));
    return l;
  }));
}

function lire(i) {
  courant = (i + GOLIOTS.length) % GOLIOTS.length;
  const g = GOLIOTS[courant];
  if (!memoire.lus.includes(g.id)) { memoire.lus.push(g.id); retenir(); }
  $('grande').src = 'img/goliot-' + g.id + '.jpg';
  $('grande').alt = 'Goliot « ' + g.titre + ' », ' + g.par;
  $('position').textContent = (courant + 1) + ' sur ' + GOLIOTS.length;
  $('votes').replaceChildren(...boutons(g, true));
  zoomer(1);
  $('page').scrollTo(0, 0);
  dessiner();
}
/* Zoom de la page, en gardant sous les doigts (ou la souris) le point visé. */
let echelle = 1, dernierPincement = 0;
const largeur = () => Math.min($('page').clientWidth, 720);
function zoomer(z, x, y) {
  const p = $('page'), img = $('grande'), a = img.getBoundingClientRect(), c = p.getBoundingClientRect();
  x ??= c.left + c.width / 2; y ??= c.top;
  const fx = (x - a.left) / (a.width || 1), fy = (y - a.top) / (a.height || 1);
  echelle = Math.min(5, Math.max(1, z));
  img.style.width = echelle === 1 ? '' : Math.round(largeur() * echelle) + 'px';
  const b = img.getBoundingClientRect();
  p.scrollLeft += b.left + fx * b.width - x;
  p.scrollTop += b.top + fy * b.height - y;
  $('zoom').textContent = echelle > 1.05 ? 'Réduire' : 'Agrandir';
}
const fermer = () => { location.hash = 'goliots'; };
let pince = null;
const ecart = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
$('page').addEventListener('touchstart', (e) => { if (e.touches.length === 2) pince = { d: ecart(e.touches), z: echelle }; }, { passive: true });
$('page').addEventListener('touchmove', (e) => {
  if (!pince || e.touches.length !== 2) return;
  e.preventDefault();
  const t = e.touches;
  zoomer(pince.z * ecart(t) / pince.d, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2);
  dernierPincement = Date.now();
}, { passive: false });
for (const fin of ['touchend', 'touchcancel']) $('page').addEventListener(fin, (e) => { if (e.touches.length < 2) pince = null; });
/* Pincement sur le pavé tactile d'un ordinateur. */
$('page').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoomer(echelle * Math.exp(-e.deltaY / 100), e.clientX, e.clientY); } }, { passive: false });
$('lecture').addEventListener('gesturestart', (e) => e.preventDefault());
const aller = (d) => { lire(courant + d); history.replaceState(null, '', '#lire-' + GOLIOTS[courant].id); };
$('avant').addEventListener('click', () => aller(-1));
$('apres').addEventListener('click', () => aller(1));
$('zoom').addEventListener('click', () => zoomer(echelle > 1.05 ? 1 : Math.max(1.5, 860 / largeur())));
$('page').addEventListener('click', () => { if (Date.now() - dernierPincement > 500) fermer(); });
$('retour').addEventListener('click', fermer);
addEventListener('resize', () => { if (!$('lecture').hidden && echelle > 1) zoomer(echelle); });

/* Fenêtre d'explication : une fois à la première visite, puis à la demande. */
function expliquer() { if (!$('aidevote').open) $('aidevote').showModal(); }
$('regles').addEventListener('click', expliquer);
$('compris').addEventListener('click', () => $('aidevote').close());
$('aidevote').addEventListener('click', (e) => { if (e.target === $('aidevote')) $('aidevote').close(); });
$('aidevote').addEventListener('close', () => { memoire.vu = true; retenir(); });
addEventListener('keydown', (e) => {
  if ($('lecture').hidden) return;
  if (e.key === 'ArrowLeft') aller(-1);
  if (e.key === 'ArrowRight') aller(1);
  if (e.key === 'Escape') fermer();
});
let positionGalerie = 0;
function router() {
  const h = location.hash.slice(1), g = GOLIOTS.findIndex((x) => 'lire-' + x.id === h);
  const vue = !moi ? 'accueil' : h === 'bulletin' ? 'bulletin' : g >= 0 ? 'lecture' : 'galerie';
  if (!$('galerie').hidden) positionGalerie = scrollY;
  for (const v of ['accueil', 'galerie', 'lecture', 'bulletin']) $(v).hidden = v !== vue;
  if (vue === 'lecture') lire(g); else dessiner();
  scrollTo(0, vue === 'galerie' ? positionGalerie : 0);
}
addEventListener('hashchange', router);

router();
if (memoire.nom) { $('nom').value = memoire.nom; $('nom').readOnly = true; entrer(memoire.nom, true); }
}
