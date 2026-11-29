import { Calculator, intensity, efficiency, readable } from './engine.js';
import { parsePhrase } from './voice.js';

const $ = id => document.getElementById(id);
const storageKey = 'azimut-procenty-state-v1';
const fieldIds = ['yesterday', 'today', 'successful', 'total'];
const tabs = [$('percentages-tab'), $('calculator-tab')];
const panels = [$('percentages-panel'), $('calculator-panel')];
let saved = {};
try {
  const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
  if (data && typeof data === 'object' && !Array.isArray(data)) saved = data;
} catch { /* A fresh session still works when browser storage is unavailable. */ }
const calculator = new Calculator(saved.calculator);
let selectedTab = saved.tab === 1 ? 1 : 0;
for (const id of fieldIds) {
  const value = saved[id];
  $(id).value = typeof value === 'string' && /^\d{0,9}$/.test(value) ? value : '';
  $(id).dataset.previous = $(id).value;
}

function status(message = '') {
  $('status').textContent = message || '«С 15 до 34» или «34 из 456»';
  $('status').classList.toggle('error', Boolean(message));
}

function persist() {
  const state = { calculator: calculator.serialize(), tab: selectedTab };
  for (const id of fieldIds) state[id] = $(id).value;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    status('Браузер не разрешил сохранить числа. Они доступны до закрытия страницы.');
  }
}

function renderResult(id, result) {
  $(id + '-value').textContent = result.value;
  $(id + '-value').className = 'value ' + result.tone;
  $(id + '-detail').textContent = result.detail;
  $(id + '-detail').hidden = !result.detail;
  $(id + '-detail').classList.toggle('error', result.tone === 'error');
}

function renderPercentages() {
  renderResult('intensity', intensity($('yesterday').value, $('today').value));
  renderResult('efficiency', efficiency($('successful').value, $('total').value));
}

function renderCalculator() {
  $('calculator-display').textContent = readable(calculator.input || '0');
  $('calculator-previous').textContent = calculator.previous ? readable(calculator.previous) + ' =' : '';
  $('calculator-error').textContent = calculator.error;
  $('calculator-error').hidden = !calculator.error;
  $('display-scroll').scrollLeft = $('display-scroll').scrollWidth;
}

function selectTab(index, save = true) {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  selectedTab = index;
  tabs.forEach((tab, position) => {
    tab.setAttribute('aria-selected', String(position === index));
    tab.tabIndex = position === index ? 0 : -1;
    panels[position].hidden = position !== index;
  });
  if (save) persist();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(index));
  tab.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const next = 1 - index;
      selectTab(next);
      tabs[next].focus();
    }
  });
});

for (const id of fieldIds) {
  $(id).addEventListener('input', event => {
    const input = event.currentTarget;
    if (!/^\d{0,9}$/.test(input.value)) {
      input.value = input.dataset.previous;
      status('Укажи целые числа от 0 до 999 999 999.');
      return;
    }
    input.dataset.previous = input.value;
    status();
    renderPercentages();
    persist();
  });
  $(id).addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const next = id === 'yesterday' ? 'today' : id === 'successful' ? 'total' : null;
      if (next) $(next).focus();
      else event.currentTarget.blur();
    }
  });
}

function calculate(key) {
  calculator.press(key);
  renderCalculator();
  persist();
}

$('keypad').addEventListener('click', event => {
  const button = event.target.closest('button[data-key]');
  if (button) calculate(button.dataset.key);
});

document.addEventListener('keydown', event => {
  if (selectedTab !== 1 || event.ctrlKey || event.metaKey || event.altKey
      || event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
  const aliases = { '*': '×', '/': '÷', '-': '−', '.': ',', Enter: '=', Backspace: '⌫', Delete: 'C', Escape: 'C' };
  const key = aliases[event.key] || event.key;
  if (/^[0-9+−×÷,=]$/.test(key) || key === '⌫' || key === 'C') {
    event.preventDefault();
    calculate(key);
  }
});

function openDialog(id) {
  const dialog = $(id);
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.dataset.fallback = 'true';
    dialog.setAttribute('open', '');
  }
}

function closeDialog(id) {
  const dialog = $(id);
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => closeDialog(button.dataset.close));
});
$('install-button').addEventListener('click', () => openDialog('install-dialog'));
$('speak-button').addEventListener('click', () => {
  $('phrase-error').hidden = true;
  $('phrase').value = '';
  openDialog('voice-dialog');
  $('phrase').focus();
});
$('voice-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const parsed = parsePhrase($('phrase').value);
    if (parsed.intensity) {
      $('yesterday').value = String(parsed.intensity[0]);
      $('today').value = String(parsed.intensity[1]);
    }
    if (parsed.efficiency) {
      $('successful').value = String(parsed.efficiency[0]);
      $('total').value = String(parsed.efficiency[1]);
    }
    for (const id of fieldIds) $(id).dataset.previous = $(id).value;
    renderPercentages();
    status();
    persist();
    closeDialog('voice-dialog');
  } catch (error) {
    $('phrase-error').textContent = error.message;
    $('phrase-error').hidden = false;
  }
});

renderPercentages();
renderCalculator();
selectTab(selectedTab, false);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('install-button').hidden = standalone;

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $('offline-status').textContent = 'Расчёты готовы к работе без интернета.'; })
    .catch(() => { $('offline-status').textContent = 'Открой приложение с интернетом, чтобы сохранить его для работы без сети.'; });
}
