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
  ['14', 'Rendre ou ne pas rendre, telle est la question ?', 'Eloi']
].map(([id, titre, par]) => ({ id, titre, par: 'par ' + par }));

const $ = (id) => document.getElementById(id);
const tous = (sel) => document.querySelectorAll(sel);
const el = (tag, attrs = {}, ...enfants) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === 'onclick' ? n.addEventListener('click', v) : n.setAttribute(k, v);
  n.append(...enfants);
  return n;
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
const connu = (id) => GOLIOTS.some((g) => g.id === id);
memoire.lus = memoire.lus.filter(connu);

let moi = null;          // { nom, podium: [1er, 2e, 3e], aimes, clos }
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
  moi = { nom: r.nom, podium: r.podium.map((id) => connu(id) ? id : null), aimes: r.jaime, clos: r.clos };
  etat = '';
  router();
  if (!memoire.vuTop3 && !moi.clos) {
    if (r.ancien || r.jaime.length) {
      $('change').textContent = 'Nouvelle règle : on classe ses 3 préférés. ' + (r.ancien
        ? 'Ton super vote est devenu ton n°\u00a01, il te reste à choisir tes n°\u00a02 et\u00a03.' : 'À toi de choisir ton top 3.')
        + ' Les «\u00a0J’aime\u00a0» ne comptent plus. Et un nouveau Goliot vient d’arriver, signé Eloi\u00a0!';
      $('change').hidden = false;
    }
    expliquer();
  }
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
    r = await appeler({ action: 'voter', nom: qui.nom, appareil, podium: qui.podium });
  } catch { r = { erreur: 'technique' }; }
  enCours = false;
  if (qui !== moi) return;
  if (r.ok) etat = aEnvoyer ? 'Enregistrement…' : 'Enregistré';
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
    if (r.ok) { moi.podium = r.podium.map((id) => connu(id) ? id : null); dessiner(); }
  } catch {}
}
addEventListener('online', envoyer);
addEventListener('beforeunload', (e) => { if (aEnvoyer || enCours) e.preventDefault(); });

/* Affichage */
const RANGS = ['1er', '2e', '3e'], PTS = ['3 pts', '2 pts', '1 pt'];
/* Place un Goliot au rang r. S'il était déjà dans le top 3, il échange sa place ; sinon il remplace l'occupant. */
const placer = (g, r) => modifier(() => {
  const p = moi.podium, avant = p.indexOf(g.id);
  if (avant === r) { p[r] = null; return; }
  if (avant >= 0) p[avant] = p[r];
  p[r] = g.id;
});
const boutons = (g) => RANGS.map((nom, r) => el('button', { type: 'button', class: 'vote r' + (r + 1), 'data-g': g.id, 'data-r': r,
  'aria-label': nom + ' : « ' + g.titre + ' »', onclick: () => placer(g, r) }, nom, el('small', {}, PTS[r])));
const vignette = (id) => el('img', { src: 'img/mini-' + id + '.jpg', alt: '', width: 1131, height: 1600 });
/* En lecture : un podium dont chaque marche montre qui l'occupe. */
function podium(g) {
  const p = moi.podium, ici = p.indexOf(g.id);
  $('question').textContent = moi.clos ? (ici >= 0 ? 'Ton ' + RANGS[ici] : 'Les votes sont clos')
    : ici >= 0 ? 'C’est ton ' + RANGS[ici] + '\u00a0! Retouche pour l’enlever.' : 'Quelle place sur ton podium\u00a0?';
  const f = document.activeElement?.closest('#votes [data-r]')?.dataset.r;
  $('votes').replaceChildren(...[1, 0, 2].map((r) => {
    const autre = p[r] && p[r] !== g.id ? GOLIOTS.find((x) => x.id === p[r]) : null;
    const b = el('button', { type: 'button', class: 'marche r' + (r + 1), 'data-r': r, 'aria-pressed': ici === r,
      'aria-label': RANGS[r] + ' place, ' + PTS[r] + (autre ? ', occupée par « ' + autre.titre + ' »' : ici === r ? ', ce Goliot' : ', libre'), onclick: () => placer(g, r) },
      p[r] ? vignette(p[r]) : el('i', { class: 'libre' }), el('b', {}, RANGS[r], el('small', {}, PTS[r])));
    b.disabled = moi.clos;
    return b;
  }));
  if (f) document.querySelector(`#votes [data-r="${f}"]`)?.focus();
}
$('grille').append(...GOLIOTS.map((g) => el('article', {},
  el('button', { type: 'button', class: 'une', 'data-une': g.id, 'aria-label': 'Lire « ' + g.titre + ' »', onclick: () => { location.hash = 'lire-' + g.id; } },
    el('span', { class: 'cadre' }, el('img', { src: 'img/mini-' + g.id + '.jpg', alt: '', loading: 'lazy', width: 1131, height: 1600 }))),
  el('div', { class: 'titres' }, el('h2', {}, g.titre), el('p', { class: 'par' }, g.par), el('span', { class: 'aime', 'data-a': g.id }, 'Tu l’avais aimé')),
  el('div', { class: 'trois' }, ...boutons(g)))));

function dessiner() {
  if (!moi) return;
  const p = moi.podium, n = p.filter(Boolean).length;
  tous('.prenom').forEach((x) => { x.textContent = moi.nom; });
  $('galerie').querySelector('.nb').textContent = n === 3 ? 'Complet\u00a0!' : n ? n + ' sur 3' : 'Ton podium';
  $('mini').replaceChildren(...p.map((id, r) => el('span', { class: 'r' + (r + 1) }, ...(id ? [vignette(id)] : []), el('b', {}, RANGS[r]))));
  if (!$('lecture').hidden) podium(GOLIOTS[courant]);
  $('galerie').querySelector('.etat').textContent = moi.clos ? 'Votes clos' : etat || (n === 3 ? 'Encore modifiable' : n ? 'Continue\u00a0!' : 'Encore vide');
  $('bulletin').querySelector('.etat').textContent = moi.clos ? 'Les votes sont clos. Voici ton bulletin final.'
    : etat && etat !== 'Enregistré' ? etat : 'Enregistré au fur et à mesure. Tu peux tout changer jusqu’au 25\u00a0décembre.';
  if (moi.clos) document.querySelector('.consigne').textContent = 'Les votes sont clos, mais tu peux encore tout relire.';
  tous('[data-a]').forEach((x) => { x.hidden = moi.clos || n === 3 || p.includes(x.dataset.a) || !moi.aimes.includes(x.dataset.a); });
  tous('[data-une]').forEach((b) => {
    const g = GOLIOTS.find((x) => x.id === b.dataset.une), lu = memoire.lus.includes(g.id);
    if (p.includes(g.id)) { b.dataset.rang = p.indexOf(g.id) + 1; b.dataset.nom = RANGS[p.indexOf(g.id)]; } else delete b.dataset.rang;
    b.classList.toggle('lu', lu);
    b.setAttribute('aria-label', (lu ? 'Relire « ' : 'Lire « ') + g.titre + ' »' + (lu ? ', déjà lu' : '') + (p.includes(g.id) ? ', ' + RANGS[p.indexOf(g.id)] + ' de ton top 3' : ''));
  });
  const lus = memoire.lus.length;
  $('lus').textContent = lus === GOLIOTS.length ? 'Tout est lu, bravo !' : lus + (lus > 1 ? ' lus' : ' lu') + ' sur ' + GOLIOTS.length;
  const place = (r) => {
    const g = GOLIOTS.find((x) => x.id === p[r]);
    return [el('h2', {}, el('i', { class: 'puce r' + (r + 1) }, RANGS[r]), r === 2 ? '1 point' : (3 - r) + ' points'),
      g ? el('div', { class: 'place' }, el('img', { src: 'img/mini-' + g.id + '.jpg', alt: '', width: 1131, height: 1600 }),
        el('div', {}, el('h3', {}, g.titre), el('p', {}, g.par), el('div', { class: 'trois' }, ...boutons(g))))
        : el('p', { class: 'vide' }, moi.clos ? 'Tu n’as pas utilisé cette place.' : 'Pas encore choisi.')];
  };
  /* On ne perd pas le focus clavier quand la liste se redessine. */
  const f = document.activeElement?.closest('#bulletin [data-g]')?.dataset;
  $('premier').replaceChildren(...place(0));
  $('suivants').replaceChildren(...place(1), ...place(2));
  if (f) document.querySelector(`#bulletin [data-g="${f.g}"][data-r="${f.r}"]`)?.focus();
  tous('.vote').forEach((b) => {
    const r = +b.dataset.r, la = p[r] === b.dataset.g;
    b.setAttribute('aria-pressed', la);
    b.classList.toggle('prise', !!p[r] && !la);
    b.disabled = moi.clos;
  });
}

function lire(i) {
  courant = (i + GOLIOTS.length) % GOLIOTS.length;
  const g = GOLIOTS[courant];
  if (!memoire.lus.includes(g.id)) { memoire.lus.push(g.id); retenir(); }
  $('grande').src = 'img/goliot-' + g.id + '.jpg';
  $('grande').alt = 'Goliot « ' + g.titre + ' », ' + g.par;
  $('position').textContent = (courant + 1) + ' sur ' + GOLIOTS.length;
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
$('aidevote').addEventListener('close', () => { memoire.vuTop3 = true; $('change').hidden = true; retenir(); });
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
