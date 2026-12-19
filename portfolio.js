const header = document.querySelector('header');
const menu = document.querySelector('.menu');
const sections = [...document.querySelectorAll('nav a')].map(link => ({
  link,
  section: document.querySelector(link.hash),
}));

function setMenu(open) {
  header.classList.toggle('expanded', open);
  menu.setAttribute('aria-expanded', String(open));
}

menu.addEventListener('click', event => {
  const open = !header.classList.contains('expanded');
  setMenu(open);
  if (open && event.detail === 0) sections[0].link.focus();
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
  if (!header.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('expanded')) {
    setMenu(false);
    menu.focus();
  }
});
matchMedia('(max-width: 950px)').addEventListener('change', () => setMenu(false));

function updateHeader() {
  header.classList.toggle('solid', window.scrollY > 24);
  const scrollDistance = document.documentElement.scrollHeight - window.innerHeight;
  header.style.setProperty('--progress', Math.min(1, Math.max(0, window.scrollY / (scrollDistance || 1))));
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const top = header.offsetHeight;
  let active;
  if (atBottom) {
    // On tall screens the last two anchors can land at the same scroll position.
    const selected = sections.find(({ link }) => link.hash === location.hash);
    active = selected?.section.getBoundingClientRect().top > top - 3 ? selected : sections.at(-1);
  } else {
    active = sections.findLast(({ section }) => section.getBoundingClientRect().top <= top + 50);
  }
  for (const item of sections) {
    if (item === active) item.link.setAttribute('aria-current', 'location');
    else item.link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', updateHeader, { passive: true });
window.addEventListener('hashchange', updateHeader);
window.addEventListener('resize', updateHeader);
window.addEventListener('load', updateHeader);

const translations = [...document.querySelectorAll('[data-ru]')].map(node => ({
  node, en: node.textContent, ru: node.dataset.ru,
}));
const languages = document.querySelectorAll('.language button');
const title = { en: document.title, ru: 'Юрий Тимошенко — бэкенд-разработчик | Go, C++ и Python' };
const attributes = [];
for (const [attribute, key] of [['aria-label', 'label'], ['alt', 'alt']]) {
  for (const node of document.querySelectorAll(`[data-${key}-ru]`)) {
    attributes.push({ node, attribute, en: node.getAttribute(attribute), ru: node.getAttribute(`data-${key}-ru`) });
  }
}

function setLanguage(lang) {
  document.documentElement.lang = lang;
  document.title = title[lang];
  for (const entry of translations) entry.node.textContent = entry[lang];
  for (const entry of attributes) entry.node.setAttribute(entry.attribute, entry[lang]);
  for (const button of languages) button.setAttribute('aria-pressed', String(button.lang === lang));
  updateMotion();
  updateHeader();
}

const motion = document.querySelector('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
try { paused = localStorage.getItem('paused') === 'true'; } catch { /* Optional preference. */ }

function updateMotion() {
  const ru = document.documentElement.lang === 'ru';
  const label = paused
    ? (ru ? 'Включить анимацию' : 'Play animations')
    : (ru ? 'Приостановить анимацию' : 'Pause animations');
  motion.hidden = reduced.matches;
  motion.setAttribute('aria-label', label);
  motion.title = label;
  motion.querySelector('path').setAttribute('d', paused ? 'M6 4v16l13-8z' : 'M8 5v14M16 5v14');
  document.documentElement.classList.toggle('still', paused || reduced.matches);
}
motion.addEventListener('click', () => {
  paused = !paused;
  updateMotion();
  try { localStorage.setItem('paused', String(paused)); } catch { /* Optional preference. */ }
});
reduced.addEventListener('change', updateMotion);
updateMotion();

for (const button of languages) {
  button.addEventListener('click', () => {
    setLanguage(button.lang);
    try { localStorage.setItem('language', button.lang); } catch { /* Storage is optional. */ }
  });
}
try {
  if (localStorage.getItem('language') === 'ru') setLanguage('ru');
} catch { /* The default page is in Russian. */ }

// Links still lead to the corresponding PDF or repository without JavaScript.
const project = document.getElementById('project');
for (const link of document.querySelectorAll('[data-open]')) {
  if (project.showModal) link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !project.showModal) return;
    event.preventDefault();
    if (link.dataset.open === 'cv') {
      document.getElementById('cv').showModal();
      return;
    }
    project.querySelector('h2').textContent = link.textContent;
    project.querySelector(':scope > a').href = link.href;
    for (const detail of project.querySelectorAll(':scope > div')) detail.hidden = detail.id !== link.dataset.open;
    project.showModal();
    project.scrollTop = 0;
  });
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

const email = document.querySelector('.email a');
const feedback = document.querySelector('.feedback');
let clearFeedback;
document.querySelector('.copy').addEventListener('click', async () => {
  const en = document.documentElement.lang === 'en';
  try {
    await navigator.clipboard.writeText(email.textContent);
    feedback.textContent = en ? 'Email copied' : 'Почта скопирована';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(email);
    feedback.textContent = en ? 'Select Copy to copy this email' : 'Выберите «Копировать»';
  }
  clearTimeout(clearFeedback);
  clearFeedback = setTimeout(() => { feedback.textContent = ''; }, 2500);
});

const viewer = document.getElementById('viewer');
const photo = viewer.querySelector('img');
const zoom = viewer.querySelector('.zoom');
const viewport = viewer.querySelector('.viewport');
const [previous, next] = viewer.querySelectorAll('.controls button');
let gallery = [];
let current = 0;

function showShot(index) {
  current = (index + gallery.length) % gallery.length;
  const source = gallery[current];
  photo.src = source.src;
  photo.alt = source.alt;
  photo.classList.remove('zoomed');
  zoom.setAttribute('aria-pressed', 'false');
  viewport.scrollTo(0, 0);
  viewer.querySelector('#shot-caption').textContent = source.alt;
  previous.hidden = next.hidden = gallery.length < 2;
}

for (const shot of document.querySelectorAll('.shot')) {
  shot.addEventListener('click', () => {
    gallery = [...shot.parentElement.querySelectorAll('.shot img')];
    showShot(gallery.indexOf(shot.querySelector('img')));
    viewer.showModal();
  });
}
previous.addEventListener('click', () => showShot(current - 1));
next.addEventListener('click', () => showShot(current + 1));
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') showShot(current + 1);
  if (event.key === 'ArrowLeft') showShot(current - 1);
});
function toggleZoom() {
  const enlarged = photo.classList.toggle('zoomed');
  zoom.setAttribute('aria-pressed', String(enlarged));
  if (enlarged) viewport.focus({ preventScroll: true });
}
photo.addEventListener('click', toggleZoom);
zoom.addEventListener('click', toggleZoom);

const reveal = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('arrived');
    reveal.unobserve(entry.target);
  }
});
for (const block of document.querySelectorAll('article, .timeline > div, .split h2, .skills > div, .bio, .channels')) {
  reveal.observe(block);
}
