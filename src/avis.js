import './style.css';
import { EMAIL, FORM_ENDPOINT } from './reviews-config.js';
import { REVIEWS } from './reviews-data.js';

const $ = (id) => document.getElementById(id);
const star = (on) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6-5.9-3.3-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
const stars = (n) => `<span class="stars" role="img" aria-label="${n} sur 5">${[1, 2, 3, 4, 5].map((i) => star(i <= n)).join('')}</span>`;
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

$('rating').innerHTML = [1, 2, 3, 4, 5].map((i) =>
  `<label class="rating__opt"><input type="radio" name="rating" value="${i}" required><span>${star(true)}<b>${i}</b></span></label>`).join('');

/* Avis publiés (fichier reviews-data.js) */
(() => {
  if (!REVIEWS.length) return;
  const list = $('reviews'); list.textContent = '';
  for (const x of REVIEWS) {
    const li = document.createElement('li'); li.className = 'review'; li.innerHTML = stars(x.rating);
    const p = document.createElement('p'); p.textContent = x.message;
    const who = document.createElement('p'); who.className = 'review__who';
    who.append([x.name, x.business].filter(Boolean).join(', '));
    const url = x.site && safeUrl(x.site);
    if (url) { who.append(' · '); const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener nofollow'; a.textContent = new URL(url).host; who.append(a); }
    li.append(p, who); list.append(li);
  }
  const avg = REVIEWS.reduce((s, x) => s + x.rating, 0) / REVIEWS.length;
  const sum = $('summary'); sum.hidden = false;
  sum.textContent = `Note moyenne : ${avg.toFixed(1).replace('.', ',')} sur 5 (${REVIEWS.length} avis)`;
})();

/* Dépôt : e-mail (endpoint Formspree si configuré, sinon mail prérempli) */
const form = $('form'), msg = $('msg');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const d = new FormData(form);
  if (d.get('website')) { msg.textContent = 'Merci !'; return; } // anti-robot
  const r = {
    name: d.get('name').trim(), business: (d.get('business') || '').trim(),
    site: safeUrl(String(d.get('site')).trim()), rating: Number(d.get('rating')), message: d.get('message').trim(),
  };
  if (!r.rating) return void (msg.textContent = 'Choisissez une note de 1 à 5.');
  if (r.name.length < 2 || r.message.length < 10) return void (msg.textContent = 'Indiquez votre nom et un avis d’au moins 10 caractères.');
  if (!r.site) return void (msg.textContent = 'Indiquez l’adresse de votre site, en commençant par https://');
  const btn = form.querySelector('button'); btn.disabled = true;
  if (FORM_ENDPOINT) {
    msg.textContent = 'Envoi…';
    try {
      const res = await fetch(FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(r) });
      if (!res.ok) throw new Error(res.status);
      form.reset(); msg.textContent = 'Merci ! Votre avis est envoyé, il sera publié après vérification.';
    } catch { msg.textContent = `Envoi impossible. Vous pouvez m’écrire à ${EMAIL}.`; }
  } else {
    const body = `Note : ${r.rating}/5\nNom : ${r.name}\nCommerce : ${r.business}\nSite : ${r.site}\n\nAvis :\n${r.message}`;
    location.href = `mailto:${EMAIL}?subject=${encodeURIComponent('Avis client')}&body=${encodeURIComponent(body)}`;
    msg.textContent = `Votre application mail s’ouvre : envoyez le message pour déposer votre avis. Sinon, écrivez à ${EMAIL}.`;
  }
  btn.disabled = false;
});
