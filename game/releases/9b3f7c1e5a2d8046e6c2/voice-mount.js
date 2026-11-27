// voice-mount.js (R16, voice/INTEGRATE.md 2): match voice, only while features.js `voice` is on (session.js V).
// When a ranked or custom series runs, a match voice is set up for it (rounds of the same series keep it); a small
// "Voice: off" button shows during the match: voice is OFF every match and starts only when BOTH players turn it on
// (the lobby pairs them). Push to talk on V by default (voice-relay.js), the red "Mic live" is drawn by voice-relay.js.
// The microphone is asked for only when the player presses "Voice: on" (voice-relay.js enable()).
// Not here (owed): plaza voice (needs the presence Worker patch, voice/plaza-presence-voice.patch, in plaza/), reports
// from voice.
import { V, S } from './session.js';
import { createMatchVoice } from './voice-relay.js';
if (V) {
  let mv = null, series = null;
  // (18 Nov) hidden means not drawn: the menu's .btn rule has its own display, which wins over the hidden attribute
  { const st = document.createElement('style'); st.textContent = '.voice-toggle[hidden],.voice-mute[hidden],.rs-voice-mic[hidden]{display:none!important}'
      + 'html.rs-voice-off .voice-toggle,html.rs-voice-off .voice-mute,html.rs-voice-off .rs-voice-mic{display:none!important}'   // R28, 18 Nov after the release: Settings > Voice chat off hides all three   // the pill too: its display:flex beat hidden, so an empty mic pill sat on every screen
      // with a mouse the keystrokes box is at the bottom left (18 to 90 px): the three voice things stack above it
      + '@media (hover:hover) and (pointer:fine){.voice-toggle{bottom:100px!important}.voice-mute{bottom:146px!important}.rs-voice-mic{left:18px!important;bottom:192px!important}}'; document.head.appendChild(st); }
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'btn sm glass voice-toggle'; btn.dataset.voice = ''; btn.hidden = true; btn.textContent = 'Voice: off';
  btn.style.cssText = 'position:fixed;left:max(18px,env(safe-area-inset-left));bottom:max(76px,calc(env(safe-area-inset-bottom) + 66px));z-index:12';   // bottom left, above the status pill, as it was (owner, 18 Nov evening: "it was good before"; the top-right try of the afternoon is undone)
  document.body.appendChild(btn);
  // owner, 18 Nov: mute the other player in a match. Shown while your own voice is on. Muted = you hear nothing from them
  // and send nothing to them (voice-relay.js mute); the choice is kept on this device for that player and can be undone.
  const mute = document.createElement('button'); let other = null;
  mute.type = 'button'; mute.className = 'btn sm glass voice-mute'; mute.dataset.voiceMute = ''; mute.hidden = true; mute.textContent = 'Mute opponent';
  mute.style.cssText = 'position:fixed;left:max(18px,env(safe-area-inset-left));bottom:max(122px,calc(env(safe-area-inset-bottom) + 112px));z-index:12';   // right above the voice switch
  document.body.appendChild(mute);
  const muteLabel = () => { const on = !!other && V.isMuted(other); mute.hidden = btn.hidden || !other || !V.state().on; mute.textContent = on ? 'Opponent muted' : 'Mute opponent'; mute.setAttribute('aria-pressed', String(on)); };
  mute.addEventListener('click', () => { if (!other) return; const was = V.isMuted(other); V.mute(other, !was);
    // R27: muted from their lobby card (the lobby's own list): "Opponent muted" could not be undone here
    if (was) { try { const l = JSON.parse(localStorage.getItem('rs-plaza-muted') || '[]'); if (Array.isArray(l) && l.includes(other)) localStorage.setItem('rs-plaza-muted', JSON.stringify(l.filter((x) => x !== other))); } catch (e) { } }
    muteLabel(); document.getElementById('game')?.focus?.(); });
  // local preview on this PC (dev-server /__local/info): there is no relay here, so the switch shows but stays off and never
  // asks for the microphone; a real site has no such route (404) and nothing changes there
  // R28, 18 Nov after the release: the Settings switch "Voice chat" (preference `voice`, default on). Off = no switch, no Mute, no pill,
  // no microphone request, and voice is turned off at once. On = as before (voice still starts only when the player presses the switch).
  const wanted = () => window.__keys?.get?.('voice') !== false; let running = false;
  const prefs = () => { const w = wanted(); document.documentElement.classList.toggle('rs-voice-off', !w);
    if (!w) { forget(); try { Promise.resolve(V.enable(false)).catch(() => { }); } catch (e) { } btn.hidden = true; } else btn.hidden = !running; label(); };
  addEventListener('rs-pref', (e) => { const k = e.detail?.key; if (k === 'voice' || k === '*') prefs(); });
  let noRelay = false;
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) fetch('/__local/info').then((r) => r.ok ? r.json() : null).then((j) => { if (j && j.localPreview === true && j.voiceRelay === false) { noRelay = true; label(); } }).catch(() => {});
  const label = () => { btn.disabled = noRelay; btn.textContent = noRelay ? 'Voice: off (no relay on this PC)' : 'Voice: ' + (V.state().on ? 'on' : 'off'); muteLabel(); };
  V.onChange?.(() => label());   // R27: the switch's text follows the engine (a refusal turns voice off by itself)
  // R30 (owner, 19 Nov: "if your vc is on why do you have to press a button in game ... shouldnt it just work?"): with Voice chat on
  // and the microphone permission already granted, every match starts with voice on by itself (push to talk as before). The
  // player's own press is remembered in this browser (rs-voice-auto): '0' = pressed off, matches start off until pressed on
  // ('1'). Voice chat off in Settings forgets it (the key is removed). Without the permission: nothing starts by itself.
  const auto = (on) => { try { localStorage.setItem('rs-voice-auto', on ? '1' : '0'); } catch (e) { } };
  const forget = () => { try { localStorage.removeItem('rs-voice-auto'); } catch (e) { } };
  btn.addEventListener('click', async () => { if (noRelay || !wanted()) return; const want = !V.state().on; try { await V.enable(want); auto(want); } catch (e) { console.warn('voice', e); } label(); document.getElementById('game')?.focus?.(); });
  // R27: voice goes OFF when the match is over (and before a new series): the microphone was left open, the status pill
  // stayed on the menu with no switch to turn it off, and the next match was joined without asking
  let wait = null;   // R28 (B): poll while the result card is up
  const leave = () => { if (wait) { clearInterval(wait); wait = null; } try { Promise.resolve(V.enable(false)).catch(() => { }); } catch (e) { } V.clearError?.(); if (mv) { V.use(null); mv = null; series = null; } btn.hidden = true; running = false; other = null; label(); };
  // R28 (A), R30: a new series starts with voice already on unless the player pressed it off ('0'), when Voice chat is on and the
  // browser ALREADY has the microphone permission (no permission query, 'prompt' or 'denied': nothing happens, the player
  // presses the switch as before; the browser asks once, and from then on it is automatic)
  const autoOn = async () => { try {
    if (!wanted() || localStorage.getItem('rs-voice-auto') === '0' || !navigator.permissions?.query) return;
    const p = await navigator.permissions.query({ name: 'microphone' }); if (p.state !== 'granted' || !mv || !wanted() || V.state().on) return;
    await V.enable(true); label(); } catch (e) { } };
  const view = (v) => {
    if (!v) return;
    if (v.status === 'running') {
      const sid = v.seriesId || v.id;
      if (!mv || series !== sid) { leave(); mv = createMatchVoice({ socket: S.socket, matchId: v.id, selfId: S.me?.id }); series = sid; V.use(mv); autoOn(); }
      else mv.setMatch(v.id);
      other = ((v.players || []).find((p) => p && p.id && p.id !== S.me?.id) || {}).id || null;   // the other player of this 1v1
      running = true; btn.hidden = !wanted(); label();
    } else if (v.status === 'complete') {
      // R28 (B): voice, the switch, Mute and the pill stay on the result card (to say gg) and end when the player leaves it
      if (!mv || wait) return;
      const st = () => window.__play?.state?.();
      if (!['match', 'result'].includes(st())) { leave(); return; }
      wait = setInterval(() => { if (!['match', 'result'].includes(st())) leave(); }, 400);
    } else if (['void', 'cancelled', 'declined'].includes(v.status)) leave();
  };
  const hook = setInterval(() => { const R = window.__play?.ranked; if (!R) return; clearInterval(hook); R.on('view', view); }, 50);
  prefs();
  S.on('signed-out', leave);
}
