# Doom Breaker for iPhone (Orion Browser)

The Chrome extension, adapted for [Orion Browser](https://apps.apple.com/us/app/id1484498200) on
iPhone. It only works on sites opened inside Orion, not in other browsers or apps. This is separate
from the native iOS app planned in `ios/`.

## Install
1. Install Orion and open it once.
2. Download `DoomBreaker-iPhone.zip` from this folder and save it in Files under
   **On My iPhone → Orion**. Don't unzip it.
3. In Orion: **Extensions → + → Install from file**, and pick the zip.
4. Open Doom Breaker from the extensions list and tick the sites to watch.
5. Open one of them. You should see "What brings you to…?"

To update, remove the old version first. That clears its settings and stats.

## Changing it
Don't edit the zip. Change `chrome/`, then run `python3 orion/build.py` and commit the new zip.
Raise the version number in `build.py` too.

## Differences from the Chrome version
- No background script: the rules run in the page. The normal Chrome version installed in Orion but
  never showed its screens. The exact cause wasn't confirmed.
- Leaving opens a blank page instead of the new tab page.
- If something fails, a short error message appears on the page.

Orion's extension support on iPhone is limited, so an Orion update could break this.
