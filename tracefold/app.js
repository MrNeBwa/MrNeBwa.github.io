const $ = selector => document.querySelector(selector);
const strings = [...document.querySelectorAll('[data-ru]')].map(node => [node, node.textContent]);
const tabs = [...document.querySelectorAll('.tabs button')];
const limit = 16 * 1024 * 1024;
let ru = false;
let engine;
let report;
let percentile = 'p95';
let visible = 30;
let message;
let busy = false;

function translate(en, russian) { return ru ? russian : en; }
function format(n) { return n.toLocaleString(ru ? 'ru' : 'en', { maximumSignificantDigits: 6 }); }
function ms(n) { return format(n) + translate(' ms', ' мс'); }

function status(en, russian, error = false) {
  message = [en, russian, error];
  $('#message').textContent = translate(en, russian);
  $('#message').classList.toggle('error', error);
}

function language() {
  document.documentElement.lang = ru ? 'ru' : 'en';
  $('#lang').textContent = ru ? 'EN' : 'RU';
  $('#lang').lang = ru ? 'en' : 'ru';
  for (const [node, en] of strings) node.textContent = translate(en, node.dataset.ru);
  if (message) status(...message);
  if (report) render();
}

function reset() {
  report = null;
  visible = 30;
  $('#results').hidden = true;
  status('', '');
}

function lock(value) {
  busy = value;
  for (const element of document.querySelectorAll('#run, #source, #log, #file')) element.disabled = busy;
}

function failure() {
  engine?.terminate();
  engine = null;
  lock(false);
  status('Could not load the analyzer. Check your connection and retry.', 'Не удалось запустить анализ. Проверь подключение и повтори попытку.', true);
}

function analyze() {
  if (busy) return;
  reset();
  const custom = $('#source').value === 'custom';
  const text = custom ? $('#log').value : '';
  if (custom && !text.trim()) return status('Paste a log or select a file.', 'Вставь лог или выбери файл.', true);
  if (new Blob([text]).size > limit) return status('Input exceeds 16 MiB.', 'Размер данных превышает 16 МиБ.', true);
  lock(true);
  status('Analyzing locally…', 'Анализирую данные в браузере…');
  try {
    if (!engine) {
      engine = new Worker('worker.js');
      engine.onerror = failure;
      engine.onmessage = ({ data }) => {
        lock(false);
        if (data.failed) return failure();
        if (data.error) return status(data.error, 'Проверь формат NDJSON. ' + data.error, true);
        report = data;
        render();
        status('Analysis complete.', 'Анализ завершён.');
      };
    }
    engine.postMessage(custom ? { text } : { size: Number($('#source').value) });
  } catch { failure(); }
}

function render() {
  $('#results').hidden = false;
  $('#total').textContent = format(report.total);
  $('#median').textContent = ms(report.p50_ms);
  $('#tail').textContent = ms(report.p95_ms);
  $('#errors').textContent = format(report.errors);
  $('#metric').textContent = percentile;
  const key = percentile + '_ms';
  const sorted = [...report.routes].sort((a, b) => b[key] - a[key]);
  const max = sorted[0][key] || 1;
  const rows = document.createDocumentFragment();
  for (const item of sorted.slice(0, visible)) {
    const row = document.createElement('tr');
    const route = row.insertCell();
    const method = document.createElement('b');
    method.textContent = item.method;
    route.append(method, ' ' + item.route);
    row.insertCell().textContent = format(item.total);
    row.insertCell().textContent = format(item.errors);
    const latency = row.insertCell();
    const bar = document.createElement('span');
    bar.style.setProperty('--value', (100 * item[key] / max) + '%');
    latency.append(bar, ms(item[key]));
    rows.append(row);
  }
  $('tbody').replaceChildren(rows);
  $('#more').hidden = visible >= sorted.length;
  const p = percentile.slice(1);
  $('#note').textContent = translate(
    'For each route, at least ' + p + '% of requests finished within the time shown. Errors include HTTP 500–599.',
    'Для каждого маршрута не менее ' + p + '% запросов завершились за указанное время или быстрее. Ошибки — ответы HTTP 500–599.'
  );
}

$('#source').onchange = () => {
  reset();
  $('#custom').hidden = $('#source').value !== 'custom';
  if ($('#custom').hidden) analyze();
  else $('#log').focus();
};
$('#log').oninput = () => {
  reset();
  $('#file').value = '';
};
$('#file').onchange = async () => {
  const file = $('#file').files[0];
  if (!file) return;
  reset();
  $('#log').value = '';
  if (file.size > limit) return status('File exceeds 16 MiB.', 'Размер файла превышает 16 МиБ.', true);
  lock(true);
  try {
    $('#log').value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    status('Cannot read this file. Select UTF-8 NDJSON.', 'Не удалось прочитать файл. Выбери NDJSON в UTF-8.', true);
  } finally { lock(false); }
};
$('#run').onclick = analyze;
for (const tab of tabs) {
  tab.onclick = () => {
    for (const button of tabs) button.setAttribute('aria-pressed', String(button === tab));
    percentile = tab.textContent;
    render();
  };
}
$('#more').onclick = () => { visible += 30; render(); };
$('#save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  a.download = 'tracefold-report.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('#lang').onclick = () => {
  ru = !ru;
  language();
  try { localStorage.setItem('language', document.documentElement.lang); } catch {}
};
try { ru = localStorage.getItem('language') === 'ru'; } catch {}
language();
analyze();
