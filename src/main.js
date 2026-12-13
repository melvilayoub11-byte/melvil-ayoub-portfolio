import './style.css';
import { PLACES_TOTAL, PLACES_RESTANTES } from './config.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* --- Offre : compteur piloté par config.js --- */
(() => {
  const left = Math.max(0, Math.min(PLACES_TOTAL, PLACES_RESTANTES));
  document.querySelector('[data-places]').textContent = `${left}/${PLACES_TOTAL}`;
  document.querySelector('[data-pips]').innerHTML = Array.from({ length: PLACES_TOTAL }, (_, i) =>
    `<i class="${i >= left ? 'is-taken' : ''}"></i>`).join('');
  if (left === 0) {
    const cta = document.querySelector('[data-offer-cta]');
    cta.textContent = 'Liste d’attente';
  }
})();

/* --- CTA collant : masqué quand la section contact est visible --- */
const sticky = document.querySelector('.sticky-cta');
// Masqué dans le hero (qui a son propre bouton) et dans la section contact
const hide = new Set();
const watch = (el, th) => new IntersectionObserver(([e]) => {
  e.isIntersecting ? hide.add(el) : hide.delete(el);
  sticky.classList.toggle('is-hidden', hide.size > 0);
}, { threshold: th }).observe(el);
watch(document.querySelector('.hero__stage'), 0.9);
watch(document.getElementById('contact'), 0.2);

/* --- Le reste (GSAP, Lenis, Three) arrive après le premier rendu --- */
const boot = async () => {
  const [{ default: gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
    import('gsap'), import('gsap/ScrollTrigger'), import('lenis'),
  ]);
  gsap.registerPlugin(ScrollTrigger);

  let lenis;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach((a) =>
      a.addEventListener('click', (e) => {
        const target = document.querySelector(a.getAttribute('href'));
        if (target) { e.preventDefault(); lenis.scrollTo(target, { offset: 0 }); }
      }));
  }

  /* Hero : progression du scroll → objet 3D + libellés */
  const steps = [...document.querySelectorAll('.hero__steps li')];
  let scene = null, last = 0;
  const onProgress = (p) => {
    last = p;
    scene?.setProgress(p);
    const idx = Math.min(2, Math.round(p * 2));
    steps.forEach((s, i) => s.classList.toggle('is-active', i === idx));
  };
  ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: (s) => onProgress(s.progress) });

  const startScene = () => import('./scene.js').then(({ initScene }) => {
    try {
      scene = initScene(document.getElementById('gl'), { reduced });
      scene.setProgress(last);
    } catch (err) { document.getElementById('gl').remove(); console.warn('WebGL indisponible', err); }
  });
  // WebGL démarre à la 1re interaction (ou après 8 s) : le premier rendu reste léger
  let started = false;
  const go = () => { if (started) return; started = true; clearTimeout(timer); startScene(); };
  const timer = setTimeout(go, 8000);
  ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'].forEach((e) =>
    addEventListener(e, go, { once: true, passive: true }));

  if (reduced) return;

  /* Apparitions */
  gsap.utils.toArray('[data-reveal]').forEach((el) =>
    gsap.from(el, { y: 28, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } }));
  gsap.from('.hero__copy > *', { y: 20, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', delay: 0.1, clearProps: 'all' });

  /* Démos : légère entrée en cascade */
  gsap.from('.demo', { y: 40, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', scrollTrigger: { trigger: '.demos__track', start: 'top 85%', once: true } });

  /* Méthode : trait qui se dessine (desktop) */
  gsap.from('.method', { '--p': 0 });
  const method = document.querySelector('.method');
  if (matchMedia('(min-width:900px)').matches) {
    gsap.fromTo(method, { borderTopColor: 'rgba(14,14,16,.1)' }, { borderTopColor: '#0E0E10', scrollTrigger: { trigger: method, start: 'top 80%', end: 'top 40%', scrub: true } });
  }
};

const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
addEventListener('load', () => idle(boot, { timeout: 1200 }), { once: true });
