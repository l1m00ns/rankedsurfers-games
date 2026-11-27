// radio-mount.js (R16, from radio/INTEGRATE.md): starts the radio (radio/radio.js, R11). OFF by default: the Settings
// switch "Radio" (keys.js preference `radio`) is the one switch; while it is off nothing of the radio is on the page and
// nothing is requested from YouTube or SoundCloud. stations.json (the owner's list) has three YouTube stations (Drum and bass, Breakcore, UG; no video shown: the owner's decision, radio/RADIO.md) since
// 18 Nov 2026 (R24, radio/STATIONS-2026-11-18.md in the lab); a placeholder entry is never shown as a station by the menu
// copy of radio.js ("No stations yet" if the list is ever empty; "My link" works). During ranked rounds the
// player leaves the page (duringRanked "unload"), in practice it stays visible (duringPractice "visible"), SoundCloud off.
import { on } from './features.js';
import { createRadio } from './radio/radio.js';
if (on('radio')) {
  const stations = await fetch('radio/stations.json').then(r => r.json()).catch(() => ({}));
  const radio = createRadio({
    stations,
    restore: false,                                        // keys.js's "radio" preference is the one switch
    focusTarget: () => document.getElementById('game'),    // the keys always go back here
    isRanked: () => !!window.__game?.rankedRun,
  });
  window.__radio = radio;
  const sync = () => radio.setEnabled(!!window.__keys?.get('radio'));
  sync(); addEventListener('rs-pref', e => { if (e.detail?.key === 'radio' || e.detail?.key === '*') sync(); });
}
