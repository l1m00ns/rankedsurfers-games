// What was added on 2026-11-13 around the menu: the mode picker, the words for moments in a run, and the Settings list.
// storm-release-1117: the stand-in parts are not loaded any more (net.js, hub.js, voice.js, trade.js, custom.js: the
// local stand-in hub; the Textures tab: taken out by the owner). Trades are offers on the lobby (trades.js, from Friends).
import './modes.js';
import './moments.js';
import './version-watch.js';   // 18 Nov, after the release: a page left open reloads itself once when a newer site version is live (idle on the home screen only; never twice for one version)
import { on } from './features.js';
// R7: the walk-around station with real players (PLAZA.md). Loaded only when the switch is on.
if (on('plaza')) import('./plaza-station.js').catch((e) => console.error('station', e));

const K = () => window.__keys, MN = () => window.__menu;
// R46 (staffPerks): the staff keys row only for an account the lobby flags (GET /api/me isModerator; never a name list)
const staff = () => on('staffPerks') && window.__staff?.() === true;

// ---------------------------------------------------------------- Settings: one short list
// Owner, 2026-11-13: "too many words, unneeded descriptions, the settings looks like a college essay". So: no
// descriptions, short labels, keys two to a line, switches three to a line. keys.js saves and applies everything.
function settings(base) {
  const k = K(); if (!k) return base;
  const top = (/^<div class="ph">[\s\S]*?<\/div>/.exec(base) || [''])[0], foot = (/<div class="settings-foot">[\s\S]*$/.exec(base) || [''])[0];
  const bind = id => `<kbd class="bind" data-bind="${id}">${k.name(k.get(id))}</kbd>`;
  const key = (label, a, b) => `<div class="scell"><span>${label}</span>${bind(a)}${b ? bind(b) : ''}</div>`;
  const tog = (label, id, attr) => `<label class="scell tg"><span>${label}</span><button type="button" class="tog${(attr ? document.fullscreenElement : k.get(id)) ? ' on' : ''}" ${attr || `data-pref="${id}"`} aria-label="${label}"></button></label>`;
  const tabs = (label, id, options, extra = '') => `<div class="srow t"><span>${label}</span><span class="sright"><span class="qtabs">${options.map(([v, l]) => `<button type="button" class="${String(k.get(id) ?? options[0][0]) === String(v) ? 'on' : ''}" data-choice="${id}" data-value="${v}">${l}</button>`).join('')}</span>${extra}</span></div>`;
  const range = (label, id, min, fallback) => `<div class="srow t"><span>${label}</span><input class="srange" type="range" min="${min}" max="100" step="1" value="${k.get(id) ?? fallback}" data-range="${id}" aria-label="${label}"></div>`;
  const fps = Number(k.get('fps')) || 0, custom = fps > 0 && ![60, 120, 144, 240].includes(fps), aspect = Number(k.get('stretchAspect')) || 1.333;
  return top + `<div class="srows short">
      <div class="sgrid">${key('Jump', 'up', 'up2')}${key('Roll', 'down', 'down2')}${key('Left', 'left', 'left2')}${key('Right', 'right', 'right2')}${key('Restart', 'resetKey')}${phone() ? '' : key('Toggle stretched res', 'stretchKey')}</div>
      <div class="sgrid three">${tog('Sound', 'audio')}${window.__radio ? tog('Radio', 'radio') : ''}${tog('Full screen', '', 'data-fullscreen')}${tog('Show FPS', 'showFps')}${tog('Keystrokes', 'keystrokes')}${on('cameraShake') ? tog('Camera shake', 'cameraShake') : ''}${on('fxToggles') ? tog('Weather', 'weather') + tog('Speed lines', 'speedLines') : ''}</div>
      ${on('fxToggles') ? tabs('Time of day', 'timeOfDay', [['changing', 'Changing'], ['day', 'Day'], ['night', 'Night']]) : ''}
      ${on('french') ? `<div class="srow t"><span>Language</span><span class="sright"><span class="qtabs"><button type="button" data-lang="en" translate="no">English</button><button type="button" data-lang="fr" translate="no">Français</button></span></span></div>` : ''}
      ${tabs('Quality', 'quality', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low'], ['potato', 'Potato']])}
      ${tabs('Resolution', 'resolution', [[100, '100%'], [75, '75%'], [50, '50%']])}
      ${stretchRow(k)}
      ${tabs('FPS cap', 'fps', [[0, 'Screen'], [60, '60'], [120, '120'], [144, '144'], [240, '240'], [-1, 'Max']], `<input class="snum${custom ? ' on' : ''}" type="number" inputmode="numeric" min="30" max="1000" step="1" placeholder="Own" value="${custom ? fps : ''}" data-fps-custom aria-label="Your own FPS cap">`)}
      ${on('rivalGhost') ? tabs('Opponent', 'rivals', [['ghost', 'Ghost'], ['marker', 'Marker'], ['off', 'Off']]) : ''}
      ${range('Sound volume', 'volume', 0, 100)}${range('Look speed', 'look', 5, 50)}${voiceRow()}
      <div class="lbl-s settings-sec">Lobby keys</div>
      <div class="sgrid">${key('Use', 'useKey')}${key('Places', 'placesKey')}${key('Chat', 'chatKey')}${on('hubKeys') ? key('Jump', 'jumpKey') + key('Run', 'runKey') + key('Show cursor (hold)', 'cursorKey') + key('Mouse look on / off', 'lookKey') : ''}${window.__voice ? key('Push to talk', 'pttKey').replace('class="scell"', k.get('voice') === false ? 'class="scell" style="opacity:.4;pointer-events:none"' : 'class="scell"') : ''}</div>
      <div class="sgrid">${key('Emote 1', 'emote1Key')}${key('Emote 2', 'emote2Key')}${key('Emote 3', 'emote3Key')}${key('Emote 4', 'emote4Key')}</div>
      ${staff() ? `<div class="sgrid">${key('Fly on / off', 'flyKey')}${key('Celebrate', 'emoteModKey')}</div>` : ''}
      <div class="srow t lobby-fixed"><span>Walking</span><span class="sright">the same keys as in a run (Keys, above)${on('hubKeys') ? '' : ' &nbsp; <kbd>Shift</kbd> run &nbsp; <kbd>Space</kbd> jump &nbsp; <kbd>Alt</kbd> cursor'}</span></div></div>` + foot;
}
// R74 (owner, 22 Nov: "add a strech res button that you can also drag"): Stretched res, a switch and a slider to drag from
// 1.00 to the screen's own shape (keys.js clamps it: never wider than the screen, so it only narrows the 3D view), with the
// usual shapes as quick picks while they fit. Picking a shape or dragging turns it on. Its key (Keys, above; none until the
// player picks one) is left out on a phone, which has no keyboard.
const phone = () => { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch (e) { return false; } };
function stretchRow(k) {
  const top = k.stretchMax(), used = Math.min(top, Number(k.get('stretchAspect')) || 1.333);
  const shapes = [...k.aspects].sort((a, b) => a[0] - b[0]), fit = shapes.some(([v]) => v <= top + 1e-9);
  const picks = shapes.map(([v, l]) => `<button type="button" class="${String(k.get('stretchAspect')) === String(v) ? 'on' : ''}" data-choice="stretchAspect" data-value="${v}"${v > top + 1e-9 ? ' hidden' : ''}>${l}</button>`).join('');
  return `<div class="srow t stretch"><span>Stretched res</span><span class="sright"><button type="button" class="tog${k.get('stretch') ? ' on' : ''}" data-pref="stretch" aria-label="Stretched res"></button><span class="qtabs" data-shapes${fit ? '' : ' hidden'}>${picks}</span><input class="srange short" type="range" min="100" max="${Math.round(top * 100)}" step="1" value="${Math.round(used * 100)}" data-aspect aria-label="How stretched"${top > 1 ? '' : ' disabled'}><b class="sval" data-aspect-value translate="no">${used.toFixed(2)}</b></span></div>`;
}
// R16 (voice/INTEGRATE.md 2): only while features.js voice is on (session.js window.__voice): push to talk (hold V, the
// default) or open mic. Voice itself is switched on in each match (both players), never here.
function voiceRow() {
  const V = window.__voice; if (!V) return '';
  const m = V.state().mode;   // R28, 18 Nov after the release: "Voice chat" switch (preference voice); the mode and key rows go grey while it is off
  const vo = K().get('voice') !== false;
  return `<div class="sgrid"><label class="scell tg"><span>Voice chat</span><button type="button" class="tog${vo ? ' on' : ''}" data-pref="voice" aria-label="Voice chat"></button></label></div><div class="srow t" data-voice-sub style="${vo ? '' : 'opacity:.4;pointer-events:none'}"><span>Voice</span><span class="sright"><span class="qtabs"><button type="button" class="${m !== 'open' ? 'on' : ''}" data-voice-mode="ptt">Push to talk (<span data-key="pttKey">${K().name(K().get('pttKey'))}</span>)</button><button type="button" class="${m === 'open' ? 'on' : ''}" data-voice-mode="open">Open mic</button></span></span></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest?.('[data-voice-mode]'); if (!b || !window.__voice) return; window.__voice.setMode(b.dataset.voiceMode); document.querySelectorAll('[data-voice-mode]').forEach(x => x.classList.toggle('on', x === b)); });
function extendSettings() {
  const panels = MN()?.PANELS; if (!panels || panels.settings.__fable) return !!panels;
  const base = panels.settings;
  panels.settings = () => settings(base());
  panels.settings.__fable = true; return true;
}
if (!extendSettings()) { const t = setInterval(() => { if (extendSettings()) clearInterval(t); }, 50); }
// The keys in the tips follow your bindings.
// 18 Nov: a key shown anywhere with data-key follows its setting; the voice engine (it reads KeyboardEvent.code) gets the chosen push-to-talk key
const CODE_OF = { 32: 'Space', 13: 'Enter', 9: 'Tab', 8: 'Backspace', 304: 'ShiftLeft', 303: 'ShiftRight', 306: 'ControlLeft', 305: 'ControlRight', 308: 'AltLeft', 307: 'AltRight', 273: 'ArrowUp', 274: 'ArrowDown', 275: 'ArrowRight', 276: 'ArrowLeft', 96: 'Backquote', 45: 'Minus', 61: 'Equal', 91: 'BracketLeft', 93: 'BracketRight', 92: 'Backslash', 59: 'Semicolon', 39: 'Quote', 44: 'Comma', 46: 'Period', 47: 'Slash', 301: 'CapsLock' };
const codeOf = c => CODE_OF[c] || (c >= 97 && c <= 122 ? 'Key' + String.fromCharCode(c - 32) : c >= 48 && c <= 57 ? 'Digit' + String.fromCharCode(c) : c >= 282 && c <= 293 ? 'F' + (c - 281) : '');
function followKeys() {
  const k = K(); if (!k) return;
  document.querySelectorAll('[data-key]').forEach(x => { x.textContent = k.name(k.get(x.dataset.key)); });
  const code = codeOf(k.get('pttKey')) || 'None'; if (window.__voice && window.__voice.state().key !== code) window.__voice.setKey(code);   // R27: 'None' = no talk key (the cell shows –); the old key kept talking. The on-screen mic still talks while held
}
addEventListener('rs-pref', () => { K()?.refresh?.(); { const o = K()?.get('voice') === false; document.querySelectorAll('[data-voice-sub],[data-bind="pttKey"]').forEach(x => { const t = x.closest('.scell') || x; t.style.opacity = o ? '.4' : ''; t.style.pointerEvents = o ? 'none' : ''; }); }   // R28: grey out voice mode and push-to-talk key while Voice chat is off
  const v = document.querySelector('.hub-tip-voice kbd'); if (v && K()) v.textContent = K().name(K().get('pttKey')); followKeys(); });
{ const t = setInterval(() => { if (K()) { clearInterval(t); followKeys(); } }, 100); }

// Full screen from Settings (the browser only allows it from a click).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fullscreen]'); if (!b) return;
  const done = () => document.querySelectorAll('[data-fullscreen]').forEach(x => x.classList.toggle('on', !!document.fullscreenElement));
  (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).then(done, done);
});
document.addEventListener('fullscreenchange', () => document.querySelectorAll('[data-fullscreen]').forEach(x => x.classList.toggle('on', !!document.fullscreenElement)));
