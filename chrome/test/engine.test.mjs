import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, MINUTE, SITES, choose, dayKey, formatDuration, newState, peek, tick } from '../engine.js';

const T0 = new Date(2026, 0, 5, 12).getTime();
function sim(strictness = 'BALANCED', goalMinutes = 60) {
  const o = { state: newState(), settings: { strictness, goalMinutes, sites: ['reddit'] }, now: T0 };
  o.tick = (extra = {}) => { o.now += 1000; return tick(o.state, o.settings, { site: 'reddit', ms: 1000, ...extra }, o.now); };
  o.choose = (a) => choose(o.state, o.settings, a, o.now);
  o.until = (limit) => { for (let i = 1; i <= limit; i++) { const v = o.tick(); if (v) return { ...v, sec: i }; } return null; };
  o.start = (a = 'purpose') => { assert.equal(o.tick().kind, 'ask'); o.choose(a); };
  return o;
}

for (const [id, l] of Object.entries(LEVELS)) {
  test(`${id}: ladder is nudge, pause, intention, intention`, () => {
    const o = sim(id);
    o.start();
    const nudge = o.until(3600);
    assert.deepEqual([nudge.kind, nudge.sec], ['nudge', l.nudgeMs / 1000]);
    for (const kind of ['pause', 'intention', 'intention']) {
      const v = o.until(3600);
      assert.deepEqual([v.kind, v.sec], [kind, l.gapMs / 1000]);
      o.choose('continue');
    }
  });
}

test('just browsing halves the first nudge', () => {
  const o = sim(); o.start('browsing');
  assert.equal(o.until(3600).sec, 300);
});
test('scroll count can trigger the nudge', () => {
  const o = sim(); o.start();
  assert.equal(o.tick({ gestures: 149 }), null);
  assert.equal(o.tick({ gestures: 1 }).kind, 'nudge');
});
test('past the daily goal, a new visit is nudged after a minute', () => {
  const o = sim('BALANCED', 30);
  o.state.days[dayKey(T0)] = { sites: { reddit: 30 * MINUTE }, reminded: 0, left: 0 };
  o.start();
  const v = o.until(3600);
  assert.equal(v.sec, 60); assert.equal(v.overGoal, true);
});
test('leaving starts a break, and coming back continues the ladder', () => {
  const o = sim(); o.start(); o.until(3600); o.until(3600);
  assert.equal(o.choose('leave'), true);
  assert.equal(o.tick().kind, 'break');
  o.now += 5 * MINUTE;
  assert.equal(o.tick(), null, 'no new question: same session');
  assert.equal(o.until(3600).kind, 'intention');
});
test('walking away from a pause starts a break; reloading quickly shows the pause again', () => {
  const o = sim(); o.start(); o.until(3600); o.until(3600);
  o.now += 5000; assert.equal(o.tick().kind, 'pause');
  o.now += 40000; assert.equal(o.tick().kind, 'break');
});
test('open anyway ends the break without a reset', () => {
  const o = sim(); o.start(); o.until(3600); o.until(3600); o.choose('leave'); o.choose('open');
  assert.equal(o.tick(), null);
});
test('long enough away asks again; a short trip does not', () => {
  const o = sim(); o.start(); o.tick();
  o.now += 4 * MINUTE; assert.equal(o.tick(), null);
  o.now += 5 * MINUTE; assert.equal(o.tick().kind, 'ask');
});
test('never mind leaves, and the next visit asks again', () => {
  const o = sim(); o.tick();
  assert.equal(o.choose('nevermind'), true);
  assert.equal(o.tick().kind, 'ask');
});
test('laptop sleep and waiting on screens do not count as time', () => {
  const o = sim(); o.tick(); o.tick(); o.choose('purpose'); o.tick({ ms: 60 * MINUTE });
  assert.equal(o.state.session.activeMs, 2000);
});
test('peek never starts a session', () => {
  const o = sim();
  assert.equal(peek(o.state, o.settings, 'reddit', o.now), null);
  assert.equal(o.state.session, null);
});
test('continue cannot skip the opening question', () => {
  const o = sim(); o.tick(); o.choose('continue');
  assert.equal(o.tick().kind, 'ask');
});
test('durations', () => assert.deepEqual([5000, 90000, 60 * MINUTE, 65 * MINUTE].map(formatDuration), ['5 sec', '1 min', '1 h', '1 h 5 min']));
test('content.js knows every site', () => {
  const src = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  for (const id of Object.keys(SITES)) assert.ok(src.includes(`'${id}'`), id);
});
