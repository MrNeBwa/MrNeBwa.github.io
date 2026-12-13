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

const translations = [...document.querySelectorAll('[data-en]')].map(node => ({
  node, ru: node.textContent, en: node.dataset.en,
}));
const labels = [...document.querySelectorAll('[data-label]')].map(node => ({
  node, ru: node.getAttribute('aria-label'), en: node.dataset.label,
}));
const languages = document.querySelectorAll('.language button');
const title = { ru: document.title, en: 'Yuriy Tsimashenka — C++, Kotlin and Python developer' };

function setLanguage(lang) {
  document.documentElement.lang = lang;
  document.title = title[lang];
  for (const entry of translations) entry.node.textContent = entry[lang];
  for (const entry of labels) entry.node.setAttribute('aria-label', entry[lang]);
  for (const button of languages) button.setAttribute('aria-pressed', String(button.lang === lang));
  updateHeader();
}

for (const button of languages) {
  button.addEventListener('click', () => {
    setLanguage(button.lang);
    try { localStorage.setItem('language', button.lang); } catch { /* Storage is optional. */ }
  });
}
try {
  if (localStorage.getItem('language') === 'en') setLanguage('en');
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
    project.querySelector('a').href = link.href;
    for (const detail of project.querySelectorAll('div')) detail.hidden = detail.id !== link.dataset.open;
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
