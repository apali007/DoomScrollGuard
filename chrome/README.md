# Doom Breaker for Chrome

The same ladder as the Android app (opening question → nudge → pause → written intention →
break) for social sites in Chrome on a computer. Plain JavaScript, no build step, no dependencies.

## Install
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this `chrome/` folder.
3. On the page that opens, tick the sites to watch. Reload any feed tabs already open.

Chrome runs the extension from the folder, so don't move or delete it. After changing the code,
click the reload icon on the extension's card, then reload the feed tabs.

## Files
| File | Role |
|---|---|
| `engine.js` | Pure rules and timings. Must match Android's `Strictness.kt`. |
| `background.js` | Keeps the session and stats in `chrome.storage.local`. |
| `content.js` | Counts time and scrolls on watched sites and draws the reminder screens. |
| `popup.*` | Stats and settings. |

Test the rules with `node --test chrome/test/engine.test.mjs`.

## Differences from Android
- Sites come from a fixed list. To add one, edit `manifest.json`, `HOSTS` in `content.js` and
  `SITES` in `engine.js`.
- Time counts only while the tab is visible and focused.
- Being away from a pause or intention screen for 30 seconds counts as leaving and starts a break.
- "Never mind" ends the visit, so the next one asks again.
- The written intention isn't saved. There is no daily recap.
- Only the `storage` permission and access to the listed sites. No network requests.
