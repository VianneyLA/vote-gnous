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
/* Ce que ce navigateur retient : son identifiant secret, et les votants de ce téléphone (identifiant, nom, Goliots lus). */
const lireMemoire = () => { try { return JSON.parse(localStorage.getItem('goliots-2026')) || {}; } catch { return {}; } };
const connu = (id) => GOLIOTS.some((g) => g.id === id);
const cle = (nom) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const memoire = lireMemoire();
if (!memoire.appareil) {
  const avant = memoire.cles || {};   // première version du site : une clé par nom
  memoire.appareil = avant[cle(memoire.nom || '')] || Object.values(avant)[0]
    || [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  delete memoire.cles;
}
if (!memoire.votants?.length) memoire.votants = memoire.nom ? [{ appareil: memoire.appareil, nom: memoire.nom, lus: memoire.lus || [] }] : [];
delete memoire.nom; delete memoire.lus;
for (const v of memoire.votants) v.lus = v.lus.filter(connu);
/* Le site est parfois ouvert dans deux onglets : on complète avec ce que l'autre a enregistré, sans rien écraser. */
function retenir(oublie) {
  for (const x of lireMemoire().votants || []) {
    const v = memoire.votants.find((y) => y.appareil === x.appareil);
    if (v) v.lus = [...new Set([...v.lus, ...x.lus])].filter(connu);
    else if (x.appareil !== oublie) memoire.votants.push(x);
  }
  try { localStorage.setItem('goliots-2026', JSON.stringify(memoire)); } catch {}
}
retenir();

let moi = null;          // bulletin affiché : { v: le votant, podium: [1er, 2e, 3e], aimes, clos, etat, aEnvoyer, enCours, attente }
let courant = 0;
const aPlusieurs = () => memoire.votants.length > 1;

/* text/plain : évite la vérification CORS préalable, qu'Apps Script ne sait pas traiter. */
async function appeler(corps) {
  const stop = new AbortController(), minuterie = setTimeout(() => stop.abort(), 30000);
  try {
    const r = await fetch(window.GOLIOTS_API, { method: 'POST', credentials: 'omit', signal: stop.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps) });
    return await r.json();
  } catch { return { erreur: 'technique' }; } finally { clearTimeout(minuterie); }
}
const top3 = (r) => r.podium.map((id) => connu(id) ? id : null);

/* Bulletins déjà chargés, un par votant du téléphone. */
const bulletins = new Map();
function charger(v, action = 'reprendre') {
  if (!bulletins.has(v.appareil)) bulletins.set(v.appareil, (async () => {
    const r = await appeler({ action, nom: v.nom, appareil: v.appareil });
    if (!r.ok) { bulletins.delete(v.appareil); return { erreur: r.erreur in MESSAGES ? r.erreur : 'technique' }; }
    v.nom = r.nom;
    return { v, podium: top3(r), aimes: r.jaime, ancien: r.ancien, clos: r.clos, etat: '', aEnvoyer: false, enCours: false, attente: null };
  })());
  return bulletins.get(v.appareil);
}

/* Entrée */
const MESSAGES = {
  nom: 'Écris un nom ou un surnom pour commencer.',
  pris: 'Ce nom est déjà pris, choisis-en un autre. Si c’est toi, continue sur l’appareil où tu as commencé.',
  inconnu: 'Ton bulletin a été remis à zéro. Choisis un nom pour recommencer.',
  clos: 'Les votes sont clos.',
  technique: 'La connexion n’a pas abouti. Réessaie dans un instant.'
};
function aide(code, ou = 'aide') {
  $(ou).textContent = MESSAGES[code];
  $(ou).classList.add('alerte');
}
const propre = (nom) => nom.replace(/\s+/g, ' ').trim();
const actuel = () => memoire.votants.find((v) => v.appareil === memoire.actif) || memoire.votants[0];
async function entrer() {
  const v = actuel() || { appareil: memoire.appareil, nom: propre($('nom').value), lus: [] }, nouveau = !memoire.votants.includes(v);
  if (!v.nom) return aide('nom');
  $('entrer').disabled = true; $('entrer').textContent = 'Un instant…';
  const b = await charger(v, nouveau ? 'ouvrir' : 'reprendre');
  $('entrer').disabled = false; $('entrer').textContent = 'Lire et voter';
  if (b.erreur === 'inconnu') return oublier(v);
  if (b.erreur) return aide(b.erreur);
  if (nouveau) memoire.votants.push(v);
  montrer(b);
  if (!memoire.vuTop3 && !b.clos) {
    if (b.ancien || b.aimes.length) {
      $('change').textContent = 'Nouvelle règle : on classe ses 3 préférés. ' + (b.ancien
        ? 'Ton super vote est devenu ton n°\u00a01, il te reste à choisir tes n°\u00a02 et\u00a03.' : 'À toi de choisir ton top 3.')
        + ' Les «\u00a0J’aime\u00a0» ne comptent plus. Et un nouveau Goliot vient d’arriver, signé Eloi\u00a0!';
      $('change').hidden = false;
    }
    expliquer();
  }
  /* Les autres votants du téléphone sont chargés d'avance : passer de l'un à l'autre est immédiat. */
  for (const x of [...memoire.votants]) if (x !== v) charger(x).then((c) => { if (c.erreur === 'inconnu') oublier(x); else dessiner(); });
}
function montrer(b) {
  moi = b; memoire.actif = b.v.appareil; retenir(); router();
}
/* La ligne a été supprimée dans le Sheet : ce votant disparaît du téléphone, ou choisit un nouveau nom s'il était seul. */
function oublier(v) {
  memoire.votants = memoire.votants.filter((x) => x.appareil !== v.appareil);
  bulletins.delete(v.appareil); retenir(v.appareil);
  if (moi && moi.v !== v) return dessiner();
  moi = null;
  preparer(); router();
  if (memoire.votants.length) entrer(); else aide('inconnu');
}
function preparer() {
  $('nom').value = actuel()?.nom || ''; $('nom').readOnly = !!actuel();
}
$('entree').addEventListener('submit', (e) => { e.preventDefault(); entrer(); });

/* Plusieurs votants sur un même téléphone : chacun son nom et son podium. */
async function choisir(v, bouton) {
  if (v === moi.v) return;
  bouton.setAttribute('aria-busy', 'true');
  const b = await charger(v);
  if (b.erreur === 'inconnu') return oublier(v);
  if (b.erreur) { moi.etat = 'Pas de réseau, réessaie'; bouton.removeAttribute('aria-busy'); return dessiner(); }
  montrer(b);
}
async function ajouter() {
  const nom = propre($('nom2').value);
  if (!nom) return aide('nom', 'aide2');
  /* Même début d'identifiant que le téléphone : dans le Sheet, on voit quels bulletins viennent du même appareil. */
  const n = Math.max(1, ...memoire.votants.map((v) => +(v.appareil.match(/-(\d+)$/)?.[1] || 1))) + 1;
  const v = { appareil: memoire.appareil.slice(0, 50) + '-' + n, nom, lus: [] };
  $('ajouter').disabled = true; $('ajouter').textContent = 'Un instant…';
  const b = await charger(v, 'ouvrir');
  $('ajouter').disabled = false; $('ajouter').textContent = 'Ajouter';
  if (b.erreur) return aide(b.erreur, 'aide2');
  if (b.clos) { bulletins.delete(v.appareil); return aide('clos', 'aide2'); }
  memoire.votants.push(v);
  $('nouveau').close();
  montrer(b); scrollTo(0, 0);
}
function demander() {
  $('nom2').value = ''; $('aide2').textContent = ''; $('aide2').classList.remove('alerte');
  $('nouveau').showModal();
}
$('nouveau').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); if (!$('ajouter').disabled) ajouter(); });
$('annuler').addEventListener('click', () => $('nouveau').close());
$('nouveau').addEventListener('click', (e) => { if (e.target === $('nouveau')) $('nouveau').close(); });
let rangee = '';
function dessinerVotants() {
  const voici = JSON.stringify([memoire.votants.map((v) => v.nom), moi.v.appareil, moi.clos]);
  if (voici === rangee) return;
  rangee = voici;
  const focus = $('votants').contains(document.activeElement);
  const noms = aPlusieurs() ? memoire.votants.map((v) =>
    el('button', { type: 'button', 'aria-pressed': v === moi.v, onclick: (e) => choisir(v, e.currentTarget) }, v.nom)) : [];
  if (!moi.clos) noms.push(el('button', { type: 'button', class: 'plus', onclick: demander }, aPlusieurs() ? '+ Ajouter' : '+ Ajouter un enfant ou un proche'));
  $('votants').replaceChildren(...noms);
  if (focus) ($('votants').querySelector('[aria-pressed=true]') || $('votants').lastChild)?.focus();
}

/* Enregistrement : un seul envoi à la fois par votant, toujours le dernier état. */
const enAttente = new Set();
function modifier(f) {
  if (moi.clos) return;
  const b = moi;
  f(); b.aEnvoyer = true; enAttente.add(b); b.etat = 'Enregistrement…'; dessiner();
  clearTimeout(b.attente); b.attente = setTimeout(() => envoyer(b), 600);
}
async function envoyer(b) {
  if (b.enCours || !b.aEnvoyer) return;
  b.enCours = true; b.aEnvoyer = false;
  const r = await appeler({ action: 'voter', nom: b.v.nom, appareil: b.v.appareil, podium: b.podium });
  b.enCours = false; if (!b.aEnvoyer) enAttente.delete(b);
  if (r.ok) b.etat = b.aEnvoyer ? 'Enregistrement…' : 'Enregistré';
  else if (r.erreur === 'clos') { b.clos = true; b.etat = ''; b.aEnvoyer = false; enAttente.delete(b); relire(b); }
  else if (r.erreur === 'inconnu') { b.aEnvoyer = false; enAttente.delete(b); return oublier(b.v); }
  else { b.aEnvoyer = true; enAttente.add(b); b.etat = 'Pas de réseau, nouvel essai…'; clearTimeout(b.attente); b.attente = setTimeout(() => envoyer(b), 5000); }
  dessiner();
  if (b.aEnvoyer && r.ok) envoyer(b);
}
/* Clôture pendant la visite : on réaffiche ce qui a vraiment été compté. */
async function relire(b) {
  const r = await appeler({ action: 'reprendre', nom: b.v.nom, appareil: b.v.appareil });
  if (r.ok) { b.podium = top3(r); dessiner(); }
}
addEventListener('online', () => enAttente.forEach(envoyer));
addEventListener('beforeunload', (e) => { if (enAttente.size) e.preventDefault(); });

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
  const a = aPlusieurs() ? moi.v.nom + ', ' : '', maj = (t) => a ? a + t : t[0].toUpperCase() + t.slice(1);
  $('question').textContent = moi.clos ? (ici >= 0 ? maj('ton ' + RANGS[ici]) : 'Les votes sont clos')
    : ici >= 0 ? maj('c’est ton ' + RANGS[ici] + '\u00a0! Retouche pour l’enlever.') : maj('quelle place sur ton podium\u00a0?');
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
  dessinerVotants();
  tous('.prenom').forEach((x) => { x.textContent = moi.v.nom; });
  $('galerie').querySelector('.nb').textContent = aPlusieurs() ? moi.v.nom : n === 3 ? 'Complet\u00a0!' : n ? n + ' sur 3' : 'Ton podium';
  $('mini').replaceChildren(...p.map((id, r) => el('span', { class: 'r' + (r + 1) }, ...(id ? [vignette(id)] : []), el('b', {}, RANGS[r]))));
  if (!$('lecture').hidden) podium(GOLIOTS[courant]);
  $('galerie').querySelector('.etat').textContent = moi.clos ? 'Votes clos' : moi.etat || (aPlusieurs() ? (n === 3 ? 'Complet\u00a0!' : n + ' sur 3') : n === 3 ? 'Encore modifiable' : n ? 'Continue\u00a0!' : 'Encore vide');
  $('bulletin').querySelector('.etat').textContent = moi.clos ? 'Les votes sont clos. Voici ton bulletin final.'
    : moi.etat && moi.etat !== 'Enregistré' ? moi.etat : 'Enregistré au fur et à mesure. Tu peux tout changer jusqu’au 25\u00a0décembre.';
  if (moi.clos) document.querySelector('.consigne').textContent = 'Les votes sont clos, mais tu peux encore tout relire.';
  tous('[data-a]').forEach((x) => { x.hidden = moi.clos || n === 3 || p.includes(x.dataset.a) || !moi.aimes.includes(x.dataset.a); });
  tous('[data-une]').forEach((b) => {
    const g = GOLIOTS.find((x) => x.id === b.dataset.une), lu = moi.v.lus.includes(g.id);
    if (p.includes(g.id)) { b.dataset.rang = p.indexOf(g.id) + 1; b.dataset.nom = RANGS[p.indexOf(g.id)]; } else delete b.dataset.rang;
    b.classList.toggle('lu', lu);
    b.setAttribute('aria-label', (lu ? 'Relire « ' : 'Lire « ') + g.titre + ' »' + (lu ? ', déjà lu' : '') + (p.includes(g.id) ? ', ' + RANGS[p.indexOf(g.id)] + ' de ton top 3' : ''));
  });
  const lus = moi.v.lus.length;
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
  if (!moi.v.lus.includes(g.id)) { moi.v.lus.push(g.id); retenir(); }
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
function expliquer() { if (!$('aidevote').open) { $('aidevote').showModal(); $('aidevote').scrollTop = 0; } }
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
preparer();
if (actuel()) entrer();
}
