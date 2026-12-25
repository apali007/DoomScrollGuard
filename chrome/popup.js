import { DEFAULT_SETTINGS, LEVELS, MINUTE, SECOND, SITES, dayKey, formatDuration, totalMs } from './engine.js';

const $ = (id) => document.getElementById(id);
let settings;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function save(change) {
  settings = { ...settings, ...change };
  chrome.storage.local.set({ settings });
}

function renderStats(state) {
  const goalMs = settings.goalMinutes * MINUTE;
  const day = state?.days?.[dayKey(Date.now())];
  const ms = totalMs(day);
  const over = ms > goalMs;
  $('status').textContent = settings.sites.length
    ? '✅ Protection is on. Reload any feed tabs that were already open.'
    : '👇 Pick the sites you scroll to turn protection on.';
  $('today').textContent = formatDuration(ms);
  $('today').className = over ? 'over' : '';
  $('goalText').textContent = `of ${settings.goalMinutes} min goal`;
  $('goalValue').textContent = `${settings.goalMinutes} min`;
  $('bar').style.width = `${Math.min(100, (ms / goalMs) * 100)}%`;
  $('bar').className = over ? 'over' : '';
  $('bySite').replaceChildren(...Object.entries(day?.sites ?? {}).filter(([, t]) => t >= SECOND).sort((a, b) => b[1] - a[1])
    .map(([site, t]) => el('li', {}, el('span', { textContent: SITES[site] }), el('span', { textContent: formatDuration(t) }))));
  $('left').textContent = day?.reminded ? `You left ${day.left} of the ${day.reminded} times you were asked to pause.` : '';

  const days = [...Array(7)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return { name: d.toLocaleDateString('en', { weekday: 'narrow' }), ms: totalMs(state?.days?.[dayKey(d)]) };
  });
  const max = Math.max(...days.map((d) => d.ms), 1);
  $('week').replaceChildren(...days.map((d) => {
    const bar = el('i', { className: d.ms > goalMs ? 'over' : '' });
    bar.style.height = `${(d.ms / max) * 66}px`;
    return el('div', {}, d.ms ? String(Math.round(d.ms / MINUTE)) : '', bar, d.name);
  }));
}

const { settings: saved, state } = await chrome.storage.local.get(['settings', 'state']);
settings = { ...DEFAULT_SETTINGS, ...saved };
let latest = state;

$('sites').append(...Object.entries(SITES).map(([id, name]) => {
  const box = el('input', { type: 'checkbox', checked: settings.sites.includes(id) });
  box.onchange = () => {
    save({ sites: box.checked ? [...settings.sites, id] : settings.sites.filter((s) => s !== id) });
    renderStats(latest);
  };
  return el('label', {}, box, name);
}));

$('levels').append(...Object.entries(LEVELS).map(([id, l]) => {
  const radio = el('input', { type: 'radio', name: 'level', checked: settings.strictness === id });
  radio.onchange = () => save({ strictness: id });
  return el('label', {}, radio, el('span', {}, `${l.emoji} ${l.label}`,
    el('small', { textContent: `Nudge after ${formatDuration(l.nudgeMs)}, reminders every ${formatDuration(l.gapMs)}. Leaving starts a ${formatDuration(l.breakMs)} break (skippable after ${formatDuration(l.skipAfter * SECOND)}).` })));
}));

$('goal').value = settings.goalMinutes;
$('goal').oninput = () => {
  save({ goalMinutes: Number($('goal').value) });
  renderStats(latest);
};

chrome.storage.onChanged.addListener((c) => {
  if (c.state) { latest = c.state.newValue; renderStats(latest); }
});
renderStats(latest);
