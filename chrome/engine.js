// Pure rules, ported from the Android app's Strictness.kt and SessionEngine.kt.
// No Chrome APIs here, so it can be tested with `node --test`.

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** Keep these numbers identical to Android's Strictness.kt. */
export const LEVELS = {
  GENTLE: { label: 'Gentle', emoji: '🌱', nudgeMs: 15 * MINUTE, nudgeGestures: 200, gapMs: 5 * MINUTE, resetMs: 2 * MINUTE, pauseLock: 5, intentionLock: 10, minWords: 2, breakMs: 2 * MINUTE, skipAfter: 10 },
  BALANCED: { label: 'Balanced', emoji: '⚖️', nudgeMs: 10 * MINUTE, nudgeGestures: 150, gapMs: 5 * MINUTE, resetMs: 5 * MINUTE, pauseLock: 10, intentionLock: 15, minWords: 3, breakMs: 5 * MINUTE, skipAfter: 30 },
  STRICT: { label: 'Strict', emoji: '🔒', nudgeMs: 5 * MINUTE, nudgeGestures: 75, gapMs: 3 * MINUTE, resetMs: 10 * MINUTE, pauseLock: 20, intentionLock: 30, minWords: 5, breakMs: 5 * MINUTE, skipAfter: 60 },
  HARDCORE: { label: 'Hardcore', emoji: '🔥', nudgeMs: 3 * MINUTE, nudgeGestures: 45, gapMs: 2 * MINUTE, resetMs: 15 * MINUTE, pauseLock: 30, intentionLock: 45, minWords: 7, breakMs: 5 * MINUTE, skipAfter: 120 },
};

export const SITES = {
  instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', x: 'X',
  reddit: 'Reddit', threads: 'Threads', linkedin: 'LinkedIn', pinterest: 'Pinterest',
  snapchat: 'Snapchat', bluesky: 'Bluesky',
};

export const DEFAULT_SETTINGS = { strictness: 'BALANCED', goalMinutes: 30, sites: [] };

const LADDER = ['nudge', 'pause', 'intention'];
const BROWSING_SCALE = 0.5;
const OVER_GOAL_NUDGE_MS = MINUTE;
/** Gone this long from a pause or intention screen counts as leaving, so it starts a break. */
export const AWAY_IS_LEAVING_MS = 30 * SECOND;
/** One tick never counts for more than this (laptop sleep, throttled timers). */
const MAX_TICK_MS = 2 * SECOND;
const KEEP_DAYS = 30;

export const newState = () => ({ session: null, breakEnds: 0, days: {} });

export function dayKey(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function today(state, now) {
  const key = dayKey(now);
  if (!state.days[key]) {
    state.days[key] = { sites: {}, reminded: 0, left: 0 };
    for (const old of Object.keys(state.days).sort().slice(0, -KEEP_DAYS)) delete state.days[old];
  }
  return state.days[key];
}

export const totalMs = (day) => Object.values(day?.sites ?? {}).reduce((a, b) => a + b, 0);

function view(state, settings, kind, site, now) {
  const rules = LEVELS[settings.strictness];
  const s = state.session;
  const todayMs = totalMs(today(state, now));
  return {
    kind,
    label: SITES[site],
    activeMs: s?.activeMs ?? 0,
    gestures: s?.gestures ?? 0,
    px: s?.px ?? 0,
    todayMs,
    goalMs: settings.goalMinutes * MINUTE,
    overGoal: todayMs >= settings.goalMinutes * MINUTE,
    lock: kind === 'pause' ? rules.pauseLock : rules.intentionLock,
    minWords: rules.minWords,
    breakEnds: state.breakEnds,
    skipAfter: rules.skipAfter,
  };
}

function startBreak(state, settings, at, now) {
  state.breakEnds = Math.max(state.breakEnds, at + LEVELS[settings.strictness].breakMs);
  state.session.hold = Math.max(state.session.hold, state.breakEnds);
  state.session.pending = null;
  today(state, now).left++;
}

/** Closing the tab or walking off from a pause or intention screen is leaving too. */
function settleAway(state, settings, now) {
  const s = state.session;
  if ((s?.pending === 'pause' || s?.pending === 'intention') && now - s.lastSeen >= AWAY_IS_LEAVING_MS) {
    startBreak(state, settings, s.lastSeen, now);
  }
}

/** What a visible but unfocused page should show. Never counts time or starts a session. */
export function peek(state, settings, site, now) {
  settleAway(state, settings, now);
  if (now < state.breakEnds) return view(state, settings, 'break', site, now);
  return state.session?.pending ? view(state, settings, state.session.pending, site, now) : null;
}

/** About once a second while a watched site is on screen and focused. Returns what to show, or null. */
export function tick(state, settings, { site, ms = 0, gestures = 0, px = 0 }, now) {
  const rules = LEVELS[settings.strictness];
  settleAway(state, settings, now);
  if (now < state.breakEnds) return view(state, settings, 'break', site, now);

  let s = state.session;
  if (!s || now - Math.max(s.lastSeen, s.hold) >= rules.resetMs) {
    s = state.session = {
      activeMs: 0, gestures: 0, px: 0, level: null, activeAtLast: 0, scale: 1, hold: 0,
      nudgeOverrideMs: totalMs(today(state, now)) >= settings.goalMinutes * MINUTE ? OVER_GOAL_NUDGE_MS : null,
      pending: 'ask', lastSeen: now,
    };
  }
  s.lastSeen = now;
  if (s.pending) return view(state, settings, s.pending, site, now);

  const counted = Math.min(Math.max(ms, 0), MAX_TICK_MS);
  s.activeMs += counted;
  s.gestures += gestures;
  s.px += px;
  const day = today(state, now);
  day.sites[site] = (day.sites[site] ?? 0) + counted;

  let due;
  if (s.level === null) {
    const nudgeMs = Math.min(rules.nudgeMs, s.nudgeOverrideMs ?? Infinity);
    due = s.activeMs >= nudgeMs * s.scale || s.gestures >= rules.nudgeGestures * s.scale;
  } else {
    due = s.activeMs - s.activeAtLast >= rules.gapMs;
  }
  if (!due) return null;

  s.level = s.level === null ? 0 : Math.min(s.level + 1, LADDER.length - 1);
  s.activeAtLast = s.activeMs;
  const kind = LADDER[s.level];
  if (kind !== 'nudge') {
    s.pending = kind;
    day.reminded++;
  }
  return view(state, settings, kind, site, now);
}

/** Applies a button press. Returns true if the page should be left. */
export function choose(state, settings, action, now) {
  const s = state.session;
  const pending = s?.pending;
  if (action === 'open') {
    state.breakEnds = 0;
  } else if (action === 'home') {
    return true;
  } else if (pending === 'ask') {
    if (action === 'nevermind') {
      state.session = null;
      return true;
    }
    if (action === 'browsing') s.scale = BROWSING_SCALE;
    if (action === 'browsing' || action === 'purpose') s.pending = null;
  } else if (pending) {
    if (action === 'leave') {
      startBreak(state, settings, now, now);
      return true;
    }
    if (action === 'continue') {
      s.pending = null;
      s.lastSeen = now;
    }
  }
  return false;
}

export function formatDuration(ms) {
  const h = Math.floor(ms / (60 * MINUTE));
  const m = Math.floor((ms % (60 * MINUTE)) / MINUTE);
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return ms >= MINUTE ? `${m} min` : `${Math.floor(ms / SECOND)} sec`;
}
