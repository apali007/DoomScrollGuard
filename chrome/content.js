// Runs only on the sites listed in manifest.json. It sees that you scroll and how
// far; it never reads the page's text, images or messages, and sends nothing online.
(() => {
  const HOSTS = {
    'instagram.com': 'instagram', 'facebook.com': 'facebook', 'youtube.com': 'youtube', 'tiktok.com': 'tiktok',
    'x.com': 'x', 'twitter.com': 'x', 'reddit.com': 'reddit', 'threads.net': 'threads', 'threads.com': 'threads',
    'linkedin.com': 'linkedin', 'pinterest.com': 'pinterest', 'snapchat.com': 'snapchat', 'bsky.app': 'bluesky',
  };
  const host = Object.keys(HOSTS).find((h) => location.hostname === h || location.hostname.endsWith(`.${h}`));
  if (!host) return;
  const site = HOSTS[host];

  // ---- Counting scrolls ----
  const GESTURE_GAP_MS = 400;
  const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ']);
  let gestures = 0;
  let px = 0;
  let lastInput = 0;
  const lastTop = new WeakMap();

  function onInput() {
    const now = Date.now();
    if (now - lastInput >= GESTURE_GAP_MS) gestures++;
    lastInput = now;
  }
  addEventListener('wheel', onInput, { capture: true, passive: true });
  addEventListener('touchmove', onInput, { capture: true, passive: true });
  addEventListener('scroll', (e) => {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (!el) return;
    const before = lastTop.get(el) ?? 0;
    lastTop.set(el, el.scrollTop);
    // Only movement you caused, not pages that scroll themselves.
    if (Date.now() - lastInput < 1000) px += Math.abs(el.scrollTop - before);
  }, { capture: true, passive: true });

  // ---- Screens ----
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, sans-serif; }
    dialog { border: 0; margin: 0; padding: 24px; width: 100vw; height: 100vh; max-width: none; max-height: none;
      background: #0E1D14; color: #fff; overflow: auto; text-align: center; }
    dialog[open] { display: grid; place-items: center; }
    dialog.pause { background: rgba(14,29,20,.97); }
    dialog.ask { background: rgba(0,0,0,.6); }
    dialog::backdrop { background: transparent; }
    .col { width: min(440px, 100%); display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .ask .col { background: #0E1D14; padding: 28px; border-radius: 24px; }
    .emoji { font-size: 48px; line-height: 1.2; }
    h1 { font-size: 28px; font-weight: 700; margin: 0; }
    p { font-size: 16px; line-height: 1.45; margin: 0; color: rgba(255,255,255,.75); }
    .strong { color: #fff; font-size: 18px; }
    .over { color: #E5735C; }
    .count { font-size: 56px; font-weight: 700; color: #6CC47C; font-variant-numeric: tabular-nums; }
    button { font-size: 16px; border-radius: 26px; border: 0; min-height: 50px; padding: 0 20px; width: 100%; cursor: pointer; color: #fff; background: #2A8040; }
    button:hover:enabled { filter: brightness(1.12); }
    button:focus-visible, textarea:focus-visible { outline: 3px solid #6CC47C; outline-offset: 2px; }
    button.line { background: none; border: 1px solid rgba(255,255,255,.35); }
    button.quiet { background: none; color: rgba(255,255,255,.8); }
    button:disabled { color: rgba(255,255,255,.45); cursor: default; }
    textarea { width: 100%; min-height: 76px; resize: none; padding: 12px; font-size: 16px; color: #fff; background: transparent;
      border: 1px solid rgba(255,255,255,.35); border-radius: 10px; }
    textarea::placeholder { color: rgba(255,255,255,.45); }
    .breath { position: relative; width: 200px; height: 200px; display: grid; place-items: center; margin: 12px 0; }
    .breath i { position: absolute; inset: 0; border-radius: 50%; background: rgba(108,196,124,.25); animation: breathe 4s ease-in-out infinite alternate; }
    .breath i + i { inset: 40px; background: rgba(108,196,124,.5); }
    .breath span { position: relative; font-size: 18px; }
    @keyframes breathe { from { transform: scale(.6); } to { transform: scale(1); } }
    @media (prefers-reduced-motion: reduce) { .breath i { animation: none; } }
    .nudge { position: fixed; inset: 0; margin: auto; width: min(440px, calc(100vw - 32px)); height: fit-content; border: 0;
      display: none; align-items: center; gap: 14px; padding: 18px; border-radius: 20px; background: #0E1D14; color: #fff; box-shadow: 0 12px 40px rgba(0,0,0,.45); }
    .nudge:popover-open { display: flex; }
    .nudge .emoji { font-size: 30px; }
    .nudge p { font-size: 14px; }
    .nudge .strong { font-size: 16px; font-weight: 600; }
    .nudge button { width: auto; background: none; color: #6CC47C; }
  `;
  const root = document.createElement('doom-breaker');
  const shadow = root.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  shadow.adoptedStyleSheets = [sheet];

  let current = null; // the blocking screen on show
  let dialog = null;
  let timers = [];

  function el(tag, props = {}, ...children) {
    const { cls, ...rest } = props;
    const node = Object.assign(document.createElement(tag), rest);
    if (cls) node.className = cls;
    node.append(...children);
    return node;
  }
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const metres = (v) => {
    const m = (v / 96) * 0.0254;
    return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : m >= 10 ? `${Math.floor(m)} m` : `${m.toFixed(1)} m`;
  };
  const every = (ms, fn) => { fn(); timers.push(setInterval(fn, ms)); };
  const button = (text, cls, action) => el('button', { type: 'button', cls, textContent: text, onclick: () => pick(action) });

  /** Calls fn with the whole seconds left until `seconds` have passed. */
  function lock(seconds, fn) {
    const end = Date.now() + seconds * 1000;
    every(200, () => fn(Math.max(0, Math.ceil((end - Date.now()) / 1000))));
  }

  const SCREENS = {
    ask: (v) => [
      el('div', { cls: 'emoji', textContent: '👋' }),
      el('h1', { textContent: `What brings you to ${v.label}?` }),
      button('Something specific', '', 'purpose'),
      button('Just browsing', 'line', 'browsing'),
      button('Never mind, close it', 'quiet', 'nevermind'),
      el('p', { textContent: '"Just browsing" means we\'ll check in sooner.' }),
    ],
    pause: (v) => {
      const word = el('span');
      const start = Date.now();
      every(200, () => { word.textContent = Math.floor((Date.now() - start) / 4000) % 2 ? 'out' : 'in'; });
      const go = button('', 'quiet', 'continue');
      lock(v.lock, (n) => { go.disabled = n > 0; go.textContent = n ? `Continue scrolling (${n})` : 'Continue scrolling'; });
      return [
        el('h1', { textContent: 'Take a breath.' }),
        el('div', { cls: 'breath' }, el('i'), el('i'), word),
        el('p', { cls: 'strong', textContent: `${v.duration} on this scroll` }),
        el('p', { textContent: `${v.gestures} scrolls · ${metres(v.px)} of feed. Today so far: ${v.today}` }),
        el('p', { cls: 'strong', textContent: 'Is this how you want to spend your time right now?' }),
        button(`Leave ${v.label}`, '', 'leave'),
        go,
      ];
    },
    intention: (v) => {
      const box = el('textarea', { maxLength: 200, placeholder: "e.g. replying to my friend's message" });
      box.setAttribute('aria-label', 'What are you looking for right now?');
      const go = button('', 'quiet', 'continue');
      lock(v.lock, (n) => {
        const words = box.value.trim().split(/\s+/).filter(Boolean).length;
        go.disabled = n > 0 || words < v.minWords;
        go.textContent = n ? `Continue (${n})` : words < v.minWords ? `Continue (write ${v.minWords}+ words)` : 'Continue scrolling';
      });
      return [
        el('div', { cls: 'emoji', textContent: '🧭' }),
        el('h1', { textContent: `${v.duration} on this scroll` }),
        el('p', { textContent: `${v.gestures} scrolls · ${metres(v.px)} · today: ${v.today}` }),
        el('p', { cls: 'strong', textContent: 'What are you looking for right now?' }),
        el('p', { textContent: "Write it down to keep going. If you can't name it, maybe it's time to stop." }),
        box,
        button(`I'm done, leave ${v.label}`, '', 'leave'),
        go,
      ];
    },
    break: (v) => {
      const left = el('div', { cls: 'count' });
      every(250, () => { left.textContent = clock(Math.max(0, Math.ceil((v.breakEnds - Date.now()) / 1000))); });
      const go = button('', 'quiet', 'open');
      lock(v.skipAfter, (n) => { go.disabled = n > 0; go.textContent = n ? `Open anyway (${n >= 60 ? clock(n) : n})` : 'Open anyway'; });
      return [
        el('div', { cls: 'emoji', textContent: '🌿' }),
        el('h1', { textContent: 'Break time' }),
        el('p', { textContent: `You chose to step away. ${v.label} will be back in` }),
        left,
        el('p', { textContent: 'Stretch, drink some water, look out a window. The feed will still be there.' }),
        button('OK, close it', '', 'home'),
        go,
      ];
    },
  };

  function mount() {
    if (!root.isConnected) document.documentElement.append(root);
  }

  function clear() {
    timers.forEach(clearInterval);
    timers = [];
    current = null;
    dialog?.remove();
    dialog = null;
  }

  function show(v) {
    if (v?.kind === 'nudge') return nudge(v);
    if (!v) return current && clear();
    pauseMedia();
    if (v.kind === current && dialog.isConnected && dialog.open) return;
    clear();
    shadow.querySelector('.nudge')?.remove();
    mount();
    current = v.kind;
    dialog = el('dialog', { cls: v.kind });
    dialog.append(el('div', { cls: 'col' }, ...SCREENS[v.kind](v)));
    shadow.append(dialog);
    dialog.showModal();
  }

  function nudge(v) {
    mount();
    shadow.querySelector('.nudge')?.remove();
    const text = el('div', { style: 'flex:1' },
      el('p', { cls: 'strong', textContent: `${v.duration} on this scroll` }),
      el('p', { textContent: `${v.gestures} scrolls · ${metres(v.px)} of feed. Still enjoying this, or just scrolling?` }));
    if (v.overGoal) text.append(el('p', { cls: 'over', textContent: `You're past your ${v.goal} daily goal (today: ${v.today}).` }));
    const card = el('div', { cls: 'nudge', popover: 'manual' },
      el('div', { cls: 'emoji', textContent: '⏳' }), text,
      el('button', { type: 'button', textContent: 'OK', onclick: () => card.remove() }));
    shadow.append(card);
    card.showPopover();
    setTimeout(() => card.remove(), 10000);
  }

  function pauseMedia() {
    document.querySelectorAll('video, audio').forEach((m) => m.pause());
  }

  // While a screen is up, the site's own keyboard shortcuts must not see what you type.
  for (const type of ['keydown', 'keypress', 'keyup']) {
    addEventListener(type, (e) => {
      if (current) {
        e.stopImmediatePropagation();
        if (e.key === 'Escape') e.preventDefault();
      } else if (type === 'keydown' && SCROLL_KEYS.has(e.key) && !e.target?.isContentEditable && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) {
        onInput();
      }
    }, true);
  }

  // ---- Talking to the background script ----
  let watched = false;
  let last = Date.now();

  async function send(msg) {
    try {
      return await chrome.runtime.sendMessage({ site, ...msg });
    } catch {
      // The extension was updated or removed; this copy is stale until the page reloads.
      if (!chrome.runtime?.id) { clearInterval(loop); clear(); }
      return null;
    }
  }

  let busy = false;
  async function step() {
    const now = Date.now();
    const ms = now - last;
    last = now;
    if (!watched || busy || document.visibilityState !== 'visible') return;
    busy = true;
    const focused = document.hasFocus();
    const counts = current ? {} : { gestures, px };
    gestures = px = 0;
    const v = await send({ type: 'tick', focused, ms, ...counts });
    busy = false;
    if (watched) show(v);
  }

  async function pick(action) {
    busy = true;
    const v = await send({ type: 'choose', action });
    busy = false;
    show(v);
  }

  function applySettings(settings) {
    watched = !!settings?.sites?.includes(site);
    if (watched) step();
    else show(null);
  }
  const loop = setInterval(step, 1000);
  document.addEventListener('visibilitychange', step);
  addEventListener('focus', step);
  chrome.storage.onChanged.addListener((c) => { if (c.settings) applySettings(c.settings.newValue); });
  chrome.storage.local.get('settings').then(({ settings }) => applySettings(settings));
})();
