// Reverse Surfers secret menu on ² (the same physical key as ` on many layouts).
// The face is deliberately the game's own light glass UI; the 300 entries live in cheat-features.js. Bot entries call the
// local backend (/api/cheats), World entries are CSS/classes on this page, Audio entries use window.__sfx (page-sound.js).
(() => {
  if (window.__reverseCheats) return;
  const DATA = window.__cheatFeatures;
  if (!DATA) { console.warn('cheat-features.js must load before cheats.js'); return; }
  const FEATURES = DATA.features, BY_ID = new Map(FEATURES.map(f => [f.id, f]));
  const KEY = 'rs-cheat-state-v1', GH = 'https://github.com/reverse-surfers/reverse-surfers';
  const root = document.documentElement;
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const speedLabel = v => String(Math.round(Number(v) * 100) / 100).replace('.', ',') + '×';
  let box = null, lab = null, busy = false, toastTimer = 0;
  let state = { active: [], tab: 'bot', q: '', onlyActive: false };
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (Array.isArray(s.active)) state.active = s.active.filter(id => BY_ID.has(id)); state.tab = ['bot', 'world', 'all'].includes(s.tab) ? s.tab : 'bot'; } catch (e) { }
  const active = new Set(state.active);

  // ---------------------------------------------------------------- auto-bot state
  const AUTO_KEY = 'rs-autobot-v2';
  const AUTO_DEFAULT = { on: false, rating: 1800, mode: 'normal', name: '', botSpeed: 1.2, target: 5000, interval: 1000, limit: 0, wins: 0, last: '' };
  let auto = { ...AUTO_DEFAULT };
  try {
    const saved = JSON.parse(localStorage.getItem(AUTO_KEY) || '{}');
    if (saved && typeof saved === 'object') for (const k of Object.keys(AUTO_DEFAULT)) if (saved[k] !== undefined) auto[k] = saved[k];
  } catch (e) { }
  auto.on = !!auto.on;
  auto.rating = [600, 900, 1200, 1800, 2500, 3200].includes(Number(auto.rating)) ? Number(auto.rating) : 1800;
  auto.mode = ['normal', 'blitz', 'coins'].includes(auto.mode) ? auto.mode : 'normal';
  auto.botSpeed = Math.max(.1, Math.min(3, Number(auto.botSpeed) || 1.2));
  auto.target = Math.max(0, Math.min(50000, Number(auto.target) || 0));
  auto.interval = Math.max(600, Math.min(15000, Number(auto.interval) || 1000));
  auto.wins = Math.max(0, Number(auto.wins) || 0);
  auto.limit = Math.max(0, Number(auto.limit) || 0);
  const AUTO_LEASE = 'rs-autobot-lease', AUTO_SAFETY = 500;
  const AUTO_TAB = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let autoTimer = 0, autoBusy = false, autoBadge = null, autoFails = 0, autoStandby = false;

  // ---------------------------------------------------------------- effects
  function fxHost() {
    let host = document.getElementById('rsf-fx');
    if (!host) { host = el('div'); host.id = 'rsf-fx'; document.body.appendChild(host); }
    host.classList.toggle('on', !!host.children.length);
    return host;
  }
  function applyVisual(f, on) {
    if (!f) return;
    if (f.fx) {
      const host = fxHost();
      let layer = host.querySelector(`[data-fx="${f.fx}"]`);
      if (on && !layer) { layer = el('div', 'rsf-layer'); layer.dataset.fx = f.fx; host.appendChild(layer); }
      if (!on && layer) layer.remove();
      host.classList.toggle('on', !!host.children.length);
    } else if (f.className) root.classList.toggle(f.className, !!on);
  }
  function save() { state.active = [...active]; try { localStorage.setItem(KEY, JSON.stringify({ active: state.active, tab: state.tab })); } catch (e) { } }
  function setVisual(f, on) {
    if (f.radio) {
      if (on) for (const id of [...active]) { const o = BY_ID.get(id); if (o && o.radio === f.radio && o.id !== f.id) { active.delete(id); applyVisual(o, false); } }
      else active.delete(f.id);
      if (on) active.add(f.id);
    } else if (on) active.add(f.id); else active.delete(f.id);
    applyVisual(f, on); save(); refreshCard(f.id); updateChrome();
  }
  function restore() {
    for (const f of FEATURES) if (active.has(f.id) && !f.radio) applyVisual(f, true);
    for (const f of FEATURES) if (active.has(f.id) && f.radio) { applyVisual(f, true); break; }
  }
  function clearWorld() {
    for (const id of [...active]) { const f = BY_ID.get(id); if (f && f.group === 'world' && (f.kind === 'toggle' || f.kind === 'radio')) { active.delete(id); applyVisual(f, false); } }
    save(); renderCards(); updateChrome();
  }
  function resetAll() {
    for (const id of [...active]) { const f = BY_ID.get(id); if (f) applyVisual(f, false); }
    active.clear(); state.active = []; save();
    document.querySelectorAll('#rsf-fx .rsf-layer').forEach(n => n.remove());
    const host = document.getElementById('rsf-fx'); if (host) host.classList.remove('on');
    renderCards(); updateChrome();
  }

  // ---------------------------------------------------------------- backend
  async function call(action, extra = {}) {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined;
    const r = await fetch((window.RS_URL || (p => p))('/api/cheats'), { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Ranked-Release': 'site-storm-20261117' }, body: JSON.stringify({ action, ...extra }), signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || j.message || `HTTP ${r.status}`);
    return j;
  }
  function toast(text, bad = false) {
    if (!box) return;
    const n = box.querySelector('[data-cheat-log]'); if (!n) return;
    n.textContent = text; n.classList.toggle('bad', !!bad); n.dataset.on = '1';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { if (n.textContent === text) n.dataset.on = ''; }, 6000);
  }
  const busyMsg = () => toast('Action en cours…');
  async function guard(fn, label) {
    if (busy) return;
    busy = true; busyMsg();
    try { const msg = await fn(); toast(msg || (label || 'Fait') + ' ✓'); }
    catch (e) { toast(e.message || String(e), true); }
    finally { busy = false; updateChrome(); }
  }

  // ---------------------------------------------------------------- actions
  async function runFeature(f) {
    if (!f || f.kind !== 'action') return;
    await guard(async () => {
      if (f.do === 'cheat') return doCheat(f);
      if (f.do === 'bot-options') return doCheat({ ...f, payload: { action: 'bot-options', ...f.payload } });
      if (f.do === 'panel') { close(); setTimeout(() => window.__menu?.openPanel?.(f.payload), 120); return 'Ouverture…'; }
      if (f.do === 'pref') { window.__keys?.set?.(f.payload.key, f.payload.value); return `${f.payload.key} = ${String(f.payload.value)}`; }
      if (f.do === 'speed') return setSpeed(f.payload);
      if (f.do === 'game') { const fn = window.__game?.[f.payload.method]; if (typeof fn !== 'function') throw new Error('Le jeu n’est pas encore prêt.'); fn(f.payload.value); return `${f.payload.method}(${String(f.payload.value)})`; }
      if (f.do === 'sound') { return doSound(f.payload); }
      if (f.do === 'url') { window.open(f.payload, '_blank', 'noopener'); return 'Lien ouvert.'; }
      if (f.do === 'special') return doSpecial(f.payload);
      throw new Error('Action inconnue.');
    }, f.name);
  }
  async function doCheat(f) {
    const { action, ...extra } = f.payload || {};
    if (!action) throw new Error('Action sans nom.');
    if (action === 'ghosts') {
      const res = await fetch((window.RS_URL || (p => p))('/api/ghosts'), { credentials: 'include', cache: 'no-store' });
      const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || 'Ghosts indisponibles.');
      const g = j.ghosts || [];
      return g.length ? `${g.length} ghosts · meilleur ${Math.max(...g.map(x => Number(x.meters) || 0))} m` : 'Aucun ghost enregistré.';
    }
    if (action === 'voice') {
      const res = await fetch((window.RS_URL || (p => p))('/api/voice/credentials'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || 'Vocal indisponible.');
      return j.local ? 'WebRTC local prêt (host candidates).' : 'Credentials relais prêts.';
    }
    const r = await call(action, extra);
    if (action === 'queue-bot' && extra.instant) setTimeout(close, 650);
    if (action === 'unlock' || action === 'rank') setTimeout(() => location.reload(), 950);
    if (action === 'match-info') return r.match ? `Match ${r.match.mode || ''} · ${r.match.status || 'active'} · ${r.match.players?.length || 0} joueurs` : 'Aucun match actif.';
    return r.message || (action + ' ✓');
  }
  async function doSound(p) {
    if (p.pack) { if (!window.__sfx) throw new Error('Le pack Wav n’est pas chargé.'); window.__sfx.play(p.pack, { volume: .8 }); return `SFX ${p.pack} joué.`; }
    if (p.file) { if (!window.__sfx) throw new Error('Le pack Wav n’est pas chargé.'); const ok = await window.__sfx.preview(p.file, .65); if (!ok) throw new Error('WAV introuvable ou illisible.'); return 'WAV joué.'; }
    throw new Error('Son inconnu.');
  }
  async function doSpecial(id) {
    if (id && typeof id === 'object') {
      if (id.auto) return startAutoPreset(id.auto);
      if (id.autoLimit !== undefined) {
        auto.limit = Math.max(0, Math.min(AUTO_SAFETY, Number(id.autoLimit) || 0));
        auto.on = true; auto.wins = 0; autoSave(); autoSchedule(50); autoUI();
        return auto.limit ? `Auto-Bot : objectif ${auto.limit} victoires.` : 'Auto-Bot : objectif illimité.';
      }
      if (id.autoInterval !== undefined) {
        auto.interval = Math.max(600, Math.min(15000, Number(id.autoInterval) || 1600));
        auto.on = true; autoSave(); autoSchedule(50); autoUI();
        return `Auto-Bot : un match toutes les ${auto.interval} ms.`;
      }
      throw new Error('Option Auto-Bot inconnue.');
    }
    if (id === 'auto-toggle') return setAuto(!auto.on);
    if (id === 'auto-stop') return setAuto(false);
    if (id === 'auto-status') return `Auto-Bot ${auto.on ? (autoStandby ? 'STANDBY' : 'ON') : 'OFF'} · ${auto.wins}/${AUTO_SAFETY} victoires · ${auto.rating} Elo · ${auto.mode} · ${auto.last || 'aucun coup joué'}.`;
    if (id === 'toggle-pack') {
      if (!window.__sfx) throw new Error('Pack Wav indisponible.');
      window.__sfx.enabled = !window.__sfx.enabled;
      return window.__sfx.enabled ? 'Pack Wav activé : les sons de course remplacent Unity.' : 'Pack Wav coupé : sons Unity d’origine.';
    }
    if (id === 'preload-pack') {
      if (!window.__sfx?.preload) throw new Error('Pack Wav indisponible.');
      const n = await window.__sfx.preload();
      return `${n} sons de course chargés.`;
    }
    if (id === 'pack-status') {
      const s = window.__sfx; return s ? `Pack ${s.enabled ? 'ON' : 'OFF'} · ${s.loaded.length} sons chargés · ${s.names.length} événements.` : 'Pack Wav absent.';
    }
    if (id === 'toggle-audio') { const k = window.__keys; if (!k) throw new Error('Réglages indisponibles.'); const on = !k.get('audio'); k.set('audio', on); return on ? 'Son activé.' : 'Son coupé.'; }
    if (id === 'sound-lab') { openLab(); return 'Sound Lab ouvert.'; }
    if (id === 'fullscreen') { if (document.fullscreenElement) await document.exitFullscreen?.(); else await document.documentElement.requestFullscreen?.(); return 'Plein écran basculé.'; }
    if (id === 'copy-source') { await navigator.clipboard?.writeText(GH); return 'Lien GitHub copié.'; }
    if (id === 'copy-name') { await navigator.clipboard?.writeText(window.__menu?.ME?.name || ''); return 'Pseudo copié.'; }
    if (id === 'copy-id') { await navigator.clipboard?.writeText(String(window.__menu?.ME?.id || '')); return 'ID copié.'; }
    if (id === 'unmute-chat') { for (const k of ['rs-chat-muted', 'rs-chat-mute', 'chat-muted']) localStorage.removeItem(k); return 'Mute du chat effacé.'; }
    if (id === 'refresh-me') { window.__menu?.refreshMe?.(); return 'Compte rafraîchi.'; }
    if (id === 'reload') { setTimeout(() => location.reload(), 250); return 'Rechargement…'; }
    if (id === 'clear-world') { clearWorld(); return 'Effets World coupés.'; }
    if (id === 'reset') { resetAll(); return 'Cheats réinitialisés.'; }
    if (id === 'close') { close(); return 'Menu fermé.'; }
    throw new Error('Action spéciale inconnue.');
  }

  // ---------------------------------------------------------------- auto-bot loop
  function autoSave() { try { localStorage.setItem(AUTO_KEY, JSON.stringify(auto)); } catch (e) { } }
  function autoUI() {
    if (!document.body) return;
    if (!autoBadge) {
      autoBadge = el('button', 'rs-auto-badge');
      autoBadge.type = 'button'; autoBadge.title = 'Ouvrir le menu Secret Surf';
      autoBadge.addEventListener('click', () => open());
      document.body.appendChild(autoBadge);
    }
    autoBadge.hidden = !auto.on;
    const autoState = auto.on ? (autoStandby ? 'STANDBY' : 'ON') : 'OFF';
    autoBadge.innerHTML = `<b>⚡ AUTO-BOT</b><span>${autoState} · ${auto.wins} win${auto.wins === 1 ? '' : 's'}</span>`;
    if (!box) return;
    const toggle = box.querySelector('[data-auto-toggle]');
    if (toggle) { toggle.classList.toggle('on', auto.on); const state = toggle.querySelector('[data-auto-state]'); if (state) state.textContent = auto.on ? 'ON' : 'OFF'; }
    const info = box.querySelector('[data-auto-info]');
    if (info) info.textContent = auto.on ? (autoStandby ? `Standby · un autre onglet joue · ${auto.wins} victoires` : `${auto.wins} victoires · ${auto.rating} Elo · ${auto.mode}${auto.name ? ' · ' + auto.name : ''}${auto.last ? ' · ' + auto.last : ''}`) : (auto.last || 'Prêt à jouer à ta place');
    const slider = box.querySelector('[data-speed]');
    const label = box.querySelector('[data-speed-val]');
    if (slider && label) {
      let v = 1; try { v = Number(localStorage.getItem('rs-game-speed')) || 1; } catch (e) { }
      if (document.activeElement !== slider) slider.value = String(v);
      label.textContent = speedLabel(v);
    }
  }
  function leaseRead() { try { const l = JSON.parse(localStorage.getItem(AUTO_LEASE) || 'null'); return l && l.id && Number.isFinite(l.ts) ? l : null; } catch (e) { return null; } }
  function leaseOwn() { try { localStorage.setItem(AUTO_LEASE, JSON.stringify({ id: AUTO_TAB, ts: Date.now() })); } catch (e) { } }
  function leaseRelease() { try { const l = leaseRead(); if (l && l.id === AUTO_TAB) localStorage.removeItem(AUTO_LEASE); } catch (e) { } }
  function leaseOther() {
    const l = leaseRead();
    if (!l || l.id === AUTO_TAB || Date.now() - l.ts > 20000) return false;
    autoStandby = true;
    return true;
  }
  function autoHalt(reason) {
    clearTimeout(autoTimer); autoTimer = 0;
    auto.on = false; autoStandby = false; auto.last = reason;
    autoSave(); leaseRelease(); autoUI();
  }
  function autoSchedule(ms) {
    clearTimeout(autoTimer); autoTimer = 0;
    if (!auto.on) { autoStandby = false; return; }
    autoTimer = setTimeout(autoTick, Math.max(50, Number(ms) || auto.interval));
  }
  async function autoTick() {
    autoTimer = 0;
    if (!auto.on) { autoStandby = false; return; }
    if (auto.limit > 0 && auto.wins >= auto.limit) { autoHalt(`Objectif ${auto.limit} victoires atteint`); return; }
    if (auto.wins >= AUTO_SAFETY) { autoHalt(`Plafond sécurité ${AUTO_SAFETY} victoires — relance pour repartir`); return; }
    if (!window.__menu?.ME?.id) { auto.last = 'Connexion requise'; autoUI(); autoSchedule(5000); return; }
    if (navigator.onLine === false) { auto.last = 'Hors ligne — reprise automatique'; autoUI(); autoSchedule(5000); return; }
    if (leaseOther()) { auto.last = 'Un autre onglet fait déjà tourner l’auto-bot'; autoUI(); autoSchedule(3000); return; }
    autoStandby = false;
    if (autoBusy) { autoSchedule(700); return; }
    leaseOwn();
    autoBusy = true;
    let next = auto.interval;
    try {
      const info = await call('match-info');
      if (!info.match) {
        await call('queue-bot', { mode: auto.mode === 'blitz' ? 'blitz' : auto.mode === 'coins' ? 'coins' : 'normal', botRating: auto.rating, botSpeed: auto.botSpeed, botTarget: auto.target, botName: auto.name || undefined, winsRequired: 1, instant: true });
        auto.last = 'Match créé';
        autoFails = 0;
      } else {
        await call('win');
        auto.wins++;
        autoFails = 0;
        auto.last = `Victoire #${auto.wins}`;
        autoSave();
      }
    } catch (e) {
      const msg = e.message || 'Erreur';
      if (/401|sign in|unauthor|session/i.test(msg)) { autoHalt('Session expirée — reconnecte-toi'); return; }
      if (/429|rate limit|too many/i.test(msg)) {
        autoFails++;
        next = Math.min(30000, 2000 * 2 ** Math.min(autoFails, 4));
        auto.last = `Limite serveur — pause ${Math.round(next / 1000)} s`;
      } else if (/no active match/i.test(msg)) {
        next = 500; auto.last = 'Match déjà terminé';
      } else {
        autoFails++;
        if (autoFails >= 6) { autoHalt(`Arrêt après ${autoFails} erreurs : ${msg}`); return; }
        next = Math.min(30000, 1500 * 2 ** Math.min(autoFails, 4));
        auto.last = `${msg} — retry ${Math.round(next / 1000)} s`;
      }
    } finally {
      autoBusy = false; autoUI();
      if (auto.on) autoSchedule(next);
    }
  }
  function setAuto(on) {
    autoFails = 0; autoStandby = false;
    auto.on = !!on;
    if (auto.on) {
      if (auto.wins >= AUTO_SAFETY) auto.wins = 0;
      if (auto.limit > 0 && auto.wins >= auto.limit) auto.wins = 0;
      autoSave(); autoSchedule(50);
    } else { clearTimeout(autoTimer); autoTimer = 0; autoSave(); leaseRelease(); }
    autoUI();
    return auto.on ? `Auto-Bot ON · ${auto.rating} Elo · ${auto.mode}` : `Auto-Bot OFF · ${auto.wins} victoires`;
  }
  function startAutoPreset(p) {
    if (p && typeof p === 'object') {
      const preset = p.rating !== undefined || p.mode !== undefined;
      if (p.rating !== undefined) auto.rating = Math.max(100, Math.min(5000, Number(p.rating) || 1800));
      if (p.mode !== undefined) auto.mode = ['normal', 'blitz', 'coins'].includes(p.mode) ? p.mode : 'normal';
      if (p.name !== undefined) auto.name = String(p.name || '');
      else if (preset) auto.name = '';
      if (p.botSpeed !== undefined) auto.botSpeed = Math.max(.1, Math.min(3, Number(p.botSpeed) || 1.2));
      else if (preset) auto.botSpeed = 1.2;
      if (p.target !== undefined) auto.target = Math.max(0, Math.min(50000, Number(p.target) || 0));
      else if (preset) auto.target = 5000;
      if (p.interval !== undefined) auto.interval = Math.max(600, Math.min(15000, Number(p.interval) || 1000));
    }
    autoFails = 0; autoStandby = false;
    auto.on = true;
    if (auto.wins >= AUTO_SAFETY) auto.wins = 0;
    if (auto.limit > 0 && auto.wins >= auto.limit) auto.wins = 0;
    autoSave(); autoSchedule(50); autoUI();
    return `Auto-Bot ON · ${auto.rating} Elo · ${auto.mode}${auto.name ? ' · ' + auto.name : ''}`;
  }
  function setSpeed(v) {
    const value = Math.max(.1, Math.min(10, Number(v) || 1));
    try { localStorage.setItem('rs-game-speed', String(value)); } catch (e) { }
    try { window.__game?.speed?.(value); } catch (e) { console.warn(e); }
    if (box) {
      const slider = box.querySelector('[data-speed]'); if (slider) slider.value = String(value);
      const label = box.querySelector('[data-speed-val]'); if (label) label.textContent = speedLabel(value);
    }
    return `Vitesse du jeu : ${speedLabel(value)}.`;
  }
  function applySavedSpeed(tries = 120) {
    let value = 1; try { value = Number(localStorage.getItem('rs-game-speed')) || 1; } catch (e) { }
    if (Math.abs(value - 1) < .001) return;
    if (window.__game?.instance) { try { window.__game.speed(value); } catch (e) { } return; }
    if (tries > 0) setTimeout(() => applySavedSpeed(tries - 1), 500);
  }

  // ---------------------------------------------------------------- features
  const TAB_LABEL = { bot: 'Bot', world: 'World', all: 'Tout' };
  const count = (g) => FEATURES.filter(f => g === 'all' || f.group === g).length;
  function cardHTML(f) {
    const on = active.has(f.id); const kind = f.kind === 'action' ? 'action' : 'toggle';
    return `<button class="cf ${on ? 'on' : ''} ${kind}" data-f="${esc(f.id)}" data-name="${esc((f.name + ' ' + f.desc + ' ' + f.section).toLowerCase())}" data-group="${f.group}" aria-pressed="${on}">
      <span class="cf-head"><span class="cf-name">${esc(f.name)}</span><span class="cf-mark">${kind === 'action' ? '→' : on ? '✓' : '+'}</span></span>
      <span class="cf-desc">${esc(f.desc)}</span>
      <span class="cf-meta">${TAB_LABEL[f.group]} · ${esc(f.section)}</span>
    </button>`;
  }
  function sectionHTML(section, group) {
    const items = FEATURES.filter(f => f.group === group && f.section === section);
    return `<section class="cs" data-sec><div class="cs-head"><h3>${esc(section)}</h3><span>${items.length}</span></div><div class="cg">${items.map(cardHTML).join('')}</div></section>`;
  }
  function tabSections() {
    const groups = ['bot', 'world'];   // all 300 cards exist in the DOM; the tabs only hide the inactive group
    let html = '';
    for (const g of groups) {
      const sections = [...new Set(FEATURES.filter(f => f.group === g).map(f => f.section))];
      html += `<div class="cgroup" data-cgroup="${g}">${sections.map(s => sectionHTML(s, g)).join('')}</div>`;
    }
    return html;
  }
  function open() {
    if (box) return;
    box = el('div', 'cheat-wrap');
    box.innerHTML = `<div class="cheat-backdrop" data-cheat-close></div>
      <section class="cheat-panel" role="dialog" aria-modal="true" aria-label="Menu secret Reverse Surfers">
        <header class="chat-head">
          <div class="chat-brand"><span class="chat-key">²</span><div><b>SECRET SURF</b><small>Reverse Surfers · <span data-cheat-count>${FEATURES.length}</span> cheats · auto-bot & vitesse</small></div></div>
          <div class="chat-head-r"><span class="chat-pack" data-pack-state></span><button class="chat-x" data-cheat-close aria-label="Fermer">×</button></div>
        </header>
        <div class="chat-auto">
          <button class="chat-auto-btn" data-auto-toggle type="button" title="Le bot joue à ta place"><span class="chat-auto-dot"></span><b>AUTO-BOT</b><em data-auto-state>OFF</em></button>
          <span class="chat-auto-info" data-auto-info>Prêt à jouer à ta place</span>
          <label class="chat-speed"><span>VITESSE</span><input data-speed type="range" min="0.1" max="10" step="0.05" value="1"><b data-speed-val>1×</b></label>
        </div>
        <div class="chat-tools">
          <div class="chat-tabs" role="tablist">
            <button data-tab="bot" role="tab">Bot <i>${count('bot')}</i></button>
            <button data-tab="world" role="tab">World <i>${count('world')}</i></button>
            <button data-tab="all" role="tab">Tout <i>${count('all')}</i></button>
          </div>
          <label class="chat-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input data-q type="search" placeholder="Chercher dans les 300…" autocomplete="off" spellcheck="false"><button data-clear-q aria-label="Effacer">×</button></label>
          <button class="chat-filter" data-only-active>Actifs <b data-active-count>0</b></button>
        </div>
        <div class="chat-body" data-cheat-body>${tabSections()}<p class="chat-empty" data-empty hidden>Aucun résultat. Essaie un autre mot ou l’onglet Tout.</p></div>
        <footer class="chat-foot">
          <p class="chat-log" data-cheat-log></p>
          <div class="chat-foot-r"><span>Auto-bot + vitesse · 300 cheats.</span><button class="chat-reset" data-reset>Réinitialiser</button><button class="chat-done" data-cheat-close>Fermer</button></div>
        </footer>
      </section>`;
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('on'));
    state.q = '';
    box.addEventListener('click', onClick);
    box.addEventListener('input', e => {
      if (e.target.matches('[data-speed]')) { setSpeed(e.target.value); return; }
      if (e.target.matches('[data-q]')) { state.q = e.target.value; state.onlyActive = false; applyFilter(); }
    });
    box.querySelector('[data-q]')?.focus({ preventScroll: true });
    applyTabs(); applyFilter(); updateChrome();
  }
  function close() { if (!box) return; const b = box; box = null; b.classList.remove('on'); setTimeout(() => b.remove(), 180); closeLab(); }
  function toggle() { box ? close() : open(); }

  function onClick(e) {
    if (e.target.closest('[data-auto-toggle]')) { toast(setAuto(!auto.on)); return; }
    if (e.target.closest('[data-cheat-close]')) return close();
    if (e.target.closest('[data-reset]')) { resetAll(); toast('Cheats réinitialisés.'); return; }
    if (e.target.closest('[data-clear-q]')) { const q = box.querySelector('[data-q]'); if (q) { q.value = ''; state.q = ''; applyFilter(); q.focus(); } return; }
    if (e.target.closest('[data-only-active]')) { state.onlyActive = !state.onlyActive; applyFilter(); return; }
    const tab = e.target.closest('[data-tab]'); if (tab) { state.tab = tab.dataset.tab; save(); applyTabs(); applyFilter(); return; }
    const c = e.target.closest('[data-f]'); if (c) {
      const f = BY_ID.get(c.dataset.f); if (!f) return;
      if (f.kind === 'action') return runFeature(f);
      setVisual(f, !active.has(f.id));
      return;
    }
    if (lab) {
      if (e.target.closest('[data-lab-close]')) return closeLab();
      const b = e.target.closest('[data-sfx]'); if (b) { window.__sfx?.preview(b.dataset.sfx, .65).then(ok => { const n = lab?.querySelector('[data-lab-note]'); if (n) n.textContent = ok ? 'Lecture : ' + b.dataset.sfx : 'WAV introuvable.'; }); return; }
    }
  }

  function applyTabs() {
    if (!box) return;
    box.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
    box.querySelectorAll('[data-cgroup]').forEach(g => { g.hidden = !(state.tab === 'all' || g.dataset.cgroup === state.tab); });
    box.querySelector('[data-only-active]')?.classList.toggle('on', state.onlyActive);
  }
  function applyFilter() {
    if (!box) return;
    const q = state.q.trim().toLowerCase();
    const global = !!q;   // typing searches all 300, not only the open tab
    let shown = 0;
    box.querySelectorAll('[data-cgroup]').forEach(g => { g.hidden = !(global || state.tab === 'all' || g.dataset.cgroup === state.tab); });
    box.querySelectorAll('[data-f]').forEach(c => {
      const f = BY_ID.get(c.dataset.f);
      const inTab = global || state.tab === 'all' || f.group === state.tab;
      const hit = !q || c.dataset.name.includes(q);
      const act = !state.onlyActive || active.has(f.id);
      const show = inTab && hit && act;
      c.hidden = !show; if (show) shown++;
    });
    box.querySelectorAll('[data-sec]').forEach(s => { s.hidden = ![...s.querySelectorAll('[data-f]')].some(c => !c.hidden); });
    const empty = box.querySelector('[data-empty]');
    if (empty) empty.hidden = shown > 0;
    const n = box.querySelector('[data-visible-count]'); if (n) n.textContent = shown;
    box.querySelector('[data-only-active]')?.classList.toggle('on', state.onlyActive);
    updateChrome();
  }
  function refreshCard(id) {
    if (!box) return;
    const c = box.querySelector(`[data-f="${CSS.escape(id)}"]`); if (!c) return;
    const f = BY_ID.get(id), on = active.has(f.id);
    c.classList.toggle('on', on); c.setAttribute('aria-pressed', on);
    const mark = c.querySelector('.cf-mark'); if (mark && f.kind !== 'action') mark.textContent = on ? '✓' : '+';
    const q = box.querySelector('[data-q]'); if (q && state.q) applyFilter();
  }
  function renderCards() { if (!box) return; box.querySelector('[data-cheat-body]').innerHTML = tabSections(); applyTabs(); applyFilter(); }
  function updateChrome() {
    if (!box) return;
    autoUI();
    const n = box.querySelector('[data-active-count]'); if (n) n.textContent = active.size;
    const pack = box.querySelector('[data-pack-state]');
    if (pack) {
      const s = window.__sfx;
      pack.textContent = s ? (s.enabled ? 'WAV' : 'UNITY') : 'AUDIO ?';
      pack.classList.toggle('off', !!s && !s.enabled);
      pack.title = s ? `Pack Wav ${s.enabled ? 'actif' : 'coupé'} · ${s.loaded.length} sons chargés` : 'page-sound.js absent';
    }
  }

  // ---------------------------------------------------------------- Sound Lab
  async function openLab() {
    if (!box || lab) return;
    lab = el('div', 'chat-lab');
    lab.innerHTML = `<div class="chat-lab-head"><div><span class="chat-key small">♪</span><b>WAV Sound Lab</b><small data-lab-count>Chargement du manifeste…</small></div><button data-lab-close aria-label="Fermer">×</button></div>
      <div class="chat-lab-tools"><input data-lab-q type="search" placeholder="Filtrer les 187 WAV…" autocomplete="off"><select data-lab-group><option value="">Tous les dossiers</option></select></div>
      <div class="chat-lab-list" data-lab-list></div><p class="chat-lab-note" data-lab-note>Les fichiers sont servis par /sfx/ depuis le dossier wav/.</p>`;
    box.querySelector('.cheat-panel').appendChild(lab);
    requestAnimationFrame(() => lab.classList.add('on'));
    lab.addEventListener('input', () => filterLab());
    lab.addEventListener('change', () => filterLab());
    const data = await window.__sfx?.manifest?.();
    if (!data || !lab) { if (lab) lab.querySelector('[data-lab-count]').textContent = 'Manifeste indisponible.'; return; }
    const files = data.files || [];
    const groups = [...new Set(files.map(f => f.group))].sort();
    lab.querySelector('[data-lab-group]').innerHTML = `<option value="">Tous les dossiers (${files.length})</option>` + groups.map(g => `<option value="${esc(g)}">${esc(g)} (${files.filter(f => f.group === g).length})</option>`).join('');
    lab.querySelector('[data-lab-list]').innerHTML = files.map(f => `<button data-sfx="${esc(f.path)}" data-g="${esc(f.group)}" data-n="${esc((f.name + ' ' + f.path).toLowerCase())}"><span>${esc(f.name)}</span><small>${esc(f.group)} · ${esc(f.path.split('/').slice(0, -1).join('/'))}</small><i>▶</i></button>`).join('');
    lab.querySelector('[data-lab-count]').textContent = `${files.length} WAV · dossier wav/`;
  }
  function filterLab() {
    if (!lab) return; const q = (lab.querySelector('[data-lab-q]').value || '').toLowerCase(); const g = lab.querySelector('[data-lab-group]').value;
    let n = 0; lab.querySelectorAll('[data-sfx]').forEach(b => { const show = (!g || b.dataset.g === g) && (!q || b.dataset.n.includes(q)); b.hidden = !show; if (show) n++; });
    lab.querySelector('[data-lab-count]').textContent = `${n} WAV affichés`;
  }
  function closeLab() { if (!lab) return; const l = lab; lab = null; l.classList.remove('on'); setTimeout(() => l.remove(), 160); }

  // ---------------------------------------------------------------- keyboard
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
    if (box && e.key === 'Escape') { if (lab) { e.preventDefault(); closeLab(); return; } e.preventDefault(); close(); return; }
    if (typing) return;
    if (e.key === '²' || e.code === 'Backquote') { e.preventDefault(); e.stopImmediatePropagation(); toggle(); return; }
    if (box) e.stopImmediatePropagation();   // the run must not react to W/A/S/D while the menu is open
  }, true);

  // ---------------------------------------------------------------- style
  const fxStyle = document.createElement('style');
  fxStyle.id = 'rs-cheat-fx-css';
  fxStyle.textContent = DATA.css;   // palettes, 40 overlay layers, HUD classes
  document.head.appendChild(fxStyle);
  const style = document.createElement('style');
  style.id = 'rs-cheat-css';
  style.textContent = `
  .cheat-wrap{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;font-family:var(--text,Nunito,system-ui,sans-serif);color:var(--navy,#0c2c55)}
  .cheat-backdrop{position:absolute;inset:0;background:rgba(14,48,92,.26);backdrop-filter:blur(14px) saturate(1.1);opacity:0;transition:opacity .2s var(--ease,ease)}
  .cheat-wrap.on .cheat-backdrop{opacity:1}
  .cheat-panel{position:relative;display:flex;flex-direction:column;width:min(1180px,calc(100vw - 32px));height:min(790px,calc(100vh - 32px));border:1px solid rgba(255,255,255,.9);border-radius:30px;background:linear-gradient(150deg,rgba(250,253,255,.94),rgba(230,243,255,.86) 58%,rgba(240,249,255,.9));box-shadow:0 36px 100px rgba(5,32,70,.3),0 1px 0 #fff inset,0 -1px 0 rgba(30,90,160,.08) inset;backdrop-filter:blur(34px) saturate(1.35);overflow:hidden;transform:translateY(12px) scale(.985);opacity:0;transition:transform .24s var(--ease,ease),opacity .2s}
  .cheat-wrap.on .cheat-panel{transform:none;opacity:1}
  .chat-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 22px 12px;flex:none}
  .chat-brand{display:flex;align-items:center;gap:12px;min-width:0}.chat-brand>div{display:grid;gap:2px;min-width:0}
  .chat-brand b{font:800 24px/.95 var(--display,system-ui);letter-spacing:.2px;color:var(--navy,#0c2c55)}
  .chat-brand small{font:600 10.5px/1.2 var(--text,system-ui);letter-spacing:.08em;text-transform:uppercase;color:#5680ab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .chat-key{display:grid;place-items:center;width:42px;height:42px;flex:none;border-radius:14px;background:linear-gradient(160deg,#ffe08a,#f1ad25);color:#132d52;font:900 20px/1 var(--display,system-ui);box-shadow:0 7px 18px rgba(241,173,37,.32),0 1px 0 rgba(255,255,255,.75) inset;border:1px solid rgba(255,255,255,.5)}
  .chat-key.small{width:30px;height:30px;border-radius:10px;font-size:15px}
  .chat-head-r{display:flex;align-items:center;gap:9px;flex:none}
  .chat-pack{font:800 9.5px/1 var(--text,system-ui);letter-spacing:.12em;padding:6px 9px;border-radius:999px;color:#16694b;background:rgba(87,220,160,.2);border:1px solid rgba(47,190,125,.35)}
  .chat-pack.off{color:#8a5b10;background:rgba(255,205,100,.22);border-color:rgba(225,165,40,.36)}
  .chat-x{width:38px;height:38px;border-radius:12px;border:1px solid rgba(30,90,160,.13);background:rgba(255,255,255,.6);color:#3b628b;font:300 25px/1 var(--text,system-ui);cursor:pointer;transition:.15s}
  .chat-x:hover{background:#fff;color:#0b2a4e;transform:rotate(4deg)}
  .chat-tools{display:flex;align-items:center;gap:9px;padding:0 22px 12px;flex-wrap:wrap;flex:none}
  .chat-tabs{display:flex;gap:4px;padding:4px;border-radius:15px;background:rgba(18,72,132,.07);border:1px solid rgba(255,255,255,.5)}
  .chat-tabs button{border:0;background:transparent;border-radius:11px;padding:8px 13px;color:#4f7398;font:700 12.5px/1 var(--text,system-ui);cursor:pointer;display:flex;align-items:center;gap:6px;transition:.15s}
  .chat-tabs button i{font:800 9px/1 var(--text,system-ui);font-style:normal;padding:3px 5px;border-radius:6px;background:rgba(18,72,132,.08);color:#6788aa}
  .chat-tabs button.on{background:#fff;color:#0b2a4e;box-shadow:0 5px 14px rgba(21,65,120,.13)}
  .chat-tabs button.on i{background:#ffd76d;color:#5b3c00}
  .chat-search{display:flex;align-items:center;gap:7px;flex:1;min-width:190px;height:36px;padding:0 10px 0 12px;border-radius:12px;border:1px solid rgba(24,78,140,.13);background:rgba(255,255,255,.62);transition:.15s}
  .chat-search:focus-within{border-color:rgba(241,173,37,.7);background:#fff;box-shadow:0 0 0 3px rgba(241,173,37,.1)}
  .chat-search svg{width:14px;height:14px;fill:none;stroke:#7292b3;stroke-width:2;flex:none}
  .chat-search input{flex:1;min-width:0;border:0;background:transparent;outline:0;font:600 12px/1 var(--text,system-ui);color:#16395f}
  .chat-search input::placeholder{color:#90a8c0;font-weight:500}
  .chat-search button{border:0;background:transparent;color:#87a0ba;font-size:17px;cursor:pointer;padding:2px 3px}
  .chat-filter{height:36px;border-radius:12px;border:1px solid rgba(24,78,140,.13);background:rgba(255,255,255,.5);color:#597b9e;font:700 11.5px/1 var(--text,system-ui);padding:0 11px;cursor:pointer;display:flex;align-items:center;gap:6px;transition:.15s}
  .chat-filter b{font:800 9px/1 var(--text,system-ui);background:rgba(24,78,140,.08);padding:3px 5px;border-radius:5px}
  .chat-filter.on,.chat-filter:hover{background:#fff;border-color:rgba(241,173,37,.55);color:#193e64}
  .chat-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 22px 14px;scrollbar-width:thin;scrollbar-color:rgba(35,95,160,.25) transparent}
  .chat-body::-webkit-scrollbar{width:8px}.chat-body::-webkit-scrollbar-thumb{background:rgba(35,95,160,.22);border-radius:9px}
  .chat-empty{margin:30px auto;padding:18px;max-width:360px;text-align:center;border:1px dashed rgba(35,95,160,.2);border-radius:14px;color:#7793ad;font:600 11px/1.5 var(--text,system-ui)}
  .cs{margin:0 0 13px}.cs-head{display:flex;align-items:center;gap:8px;margin:0 0 7px;position:sticky;top:0;z-index:2;padding:5px 2px;background:linear-gradient(180deg,rgba(239,248,255,.97),rgba(239,248,255,.72));backdrop-filter:blur(8px)}
  .cs-head h3{margin:0;font:800 10px/1 var(--text,system-ui);letter-spacing:.14em;text-transform:uppercase;color:#52779e}.cs-head span{font:700 9px/1 var(--text,system-ui);color:#8ea6bd;background:rgba(30,90,150,.07);padding:3px 6px;border-radius:5px}
  .cg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
  .cf{display:flex;flex-direction:column;gap:4px;min-height:74px;text-align:left;padding:10px 11px 8px;border-radius:13px;border:1px solid rgba(28,80,140,.1);background:rgba(255,255,255,.55);color:#163a61;font:inherit;cursor:pointer;transition:transform .13s,border-color .13s,background .13s,box-shadow .13s;position:relative;overflow:hidden}
  .cf:hover{transform:translateY(-1px);background:#fff;border-color:rgba(60,130,200,.35);box-shadow:0 6px 15px rgba(24,70,125,.08)}
  .cf:focus-visible{outline:2px solid #f1ad25;outline-offset:1px}
  .cf.on{background:linear-gradient(145deg,rgba(255,248,220,.95),rgba(255,239,185,.75));border-color:rgba(229,167,38,.6);box-shadow:0 0 0 1px rgba(255,215,100,.35) inset}
  .cf.on .cf-mark{background:#f1ad25;color:#fff;border-color:#f1ad25;transform:rotate(0)}
  .cf-head{display:flex;align-items:flex-start;justify-content:space-between;gap:7px}
  .cf-name{font:800 12.5px/1.2 var(--text,system-ui);letter-spacing:.01em}
  .cf-mark{flex:none;display:grid;place-items:center;width:18px;height:18px;border-radius:6px;border:1px solid rgba(35,85,140,.18);background:rgba(255,255,255,.7);color:#6d8dab;font:800 10px/1 var(--text,system-ui);transition:.15s}
  .cf.action .cf-mark{color:#3f83c9;font-size:12px;border-color:transparent;background:transparent}
  .cf.action:hover .cf-mark{transform:translateX(2px);color:#0e5ca0}
  .cf-desc{color:#6687a4;font:500 10px/1.35 var(--text,system-ui);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .cf-meta{font:800 8px/1 var(--text,system-ui);letter-spacing:.08em;text-transform:uppercase;color:#9ab0c4;margin-top:auto}
  .chat-foot{flex:none;padding:9px 22px 14px;border-top:1px solid rgba(28,80,140,.08);display:flex;align-items:center;gap:12px;justify-content:space-between;min-height:54px;background:rgba(248,252,255,.6)}
  .chat-log{margin:0;font:700 11px/1.3 var(--text,system-ui);color:#19704e;opacity:0;transform:translateY(2px);transition:.16s;max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .chat-log[data-on="1"]{opacity:1;transform:none}.chat-log.bad{color:#b63b3b}
  .chat-foot-r{display:flex;align-items:center;gap:8px;margin-left:auto;color:#88a0b8;font:600 9.5px/1.2 var(--text,system-ui)}
  .chat-reset,.chat-done{border-radius:10px;padding:8px 12px;cursor:pointer;font:800 10px/1 var(--text,system-ui);transition:.14s}
  .chat-reset{border:1px solid rgba(35,85,140,.13);background:transparent;color:#6988a6}.chat-reset:hover{background:#fff;color:#b13c3c}
  .chat-done{border:1px solid rgba(241,173,37,.55);background:linear-gradient(150deg,#ffe08a,#f4b52d);color:#4b3400;box-shadow:0 5px 13px rgba(229,163,35,.2)}.chat-done:hover{filter:brightness(1.04);transform:translateY(-1px)}
  .chat-lab{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;border-radius:30px;background:linear-gradient(150deg,rgba(250,253,255,.985),rgba(231,244,255,.975));transform:translateY(12px);opacity:0;transition:.2s var(--ease,ease);backdrop-filter:blur(20px)}
  .chat-lab.on{transform:none;opacity:1}
  .chat-lab-head{display:flex;align-items:center;justify-content:space-between;padding:17px 20px 11px}.chat-lab-head>div{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.chat-lab-head b{font:800 19px/1 var(--display,system-ui)}.chat-lab-head small{color:#6d8ba7;font:600 10px/1 var(--text,system-ui)}
  .chat-lab-head button{border:1px solid rgba(30,90,160,.13);background:rgba(255,255,255,.7);width:34px;height:34px;border-radius:10px;font-size:21px;color:#4b6d8e;cursor:pointer}
  .chat-lab-tools{display:flex;gap:8px;padding:0 20px 10px}.chat-lab-tools input,.chat-lab-tools select{height:34px;border-radius:10px;border:1px solid rgba(24,78,140,.14);background:rgba(255,255,255,.75);padding:0 10px;font:600 11px/1 var(--text,system-ui);color:#16395f;outline:0}
  .chat-lab-tools input{flex:1;min-width:80px}.chat-lab-tools select{max-width:220px}
  .chat-lab-list{flex:1;overflow:auto;padding:0 12px 8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;align-content:start}
  .chat-lab-list button{display:grid;grid-template-columns:1fr auto;gap:2px 8px;text-align:left;border:1px solid rgba(28,80,140,.09);border-radius:10px;background:rgba(255,255,255,.58);padding:8px 9px;cursor:pointer;color:#19405f;font:inherit;min-height:48px}
  .chat-lab-list button:hover{background:#fff;border-color:rgba(241,173,37,.55)}
  .chat-lab-list span{font:800 10.5px/1.2 var(--text,system-ui);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chat-lab-list small{grid-column:1;color:#8aa2b8;font:500 8.5px/1.2 var(--text,system-ui);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chat-lab-list i{grid-column:2;grid-row:1/3;align-self:center;color:#b48a2d;font-style:normal;font-size:11px}
  .chat-lab-note{margin:0;padding:8px 20px 13px;color:#7c96ae;font:600 9.5px/1.3 var(--text,system-ui)}
  .chat-auto{display:flex;align-items:center;gap:10px;padding:0 22px 12px;flex-wrap:wrap;flex:none}
  .chat-auto-btn{display:flex;align-items:center;gap:7px;height:36px;padding:0 12px;border-radius:12px;border:1px solid rgba(230,80,40,.25);background:linear-gradient(150deg,rgba(255,245,235,.9),rgba(255,225,205,.7));color:#8a2d0c;font:800 10px/1 var(--text,system-ui);letter-spacing:.06em;cursor:pointer;transition:.15s}
  .chat-auto-btn:hover{transform:translateY(-1px);background:#fff}
  .chat-auto-btn.on{border-color:rgba(255,90,40,.55);background:linear-gradient(150deg,#ff9a3d,#ef5a23);color:#fff;box-shadow:0 6px 16px rgba(239,90,35,.28)}
  .chat-auto-btn em{font-style:normal;font:800 9px/1 var(--text);padding:3px 5px;border-radius:5px;background:rgba(255,255,255,.45);color:inherit}
  .chat-auto-dot{width:7px;height:7px;border-radius:50%;background:#ef5a23;box-shadow:0 0 0 3px rgba(239,90,35,.14)}
  .chat-auto-btn.on .chat-auto-dot{background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.25);animation:rs-auto-pulse 1.1s infinite}
  .chat-auto-info{font:600 10px/1.3 var(--text);color:#7b5a3f;min-width:140px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .chat-speed{display:flex;align-items:center;gap:7px;height:36px;padding:0 10px;border-radius:12px;border:1px solid rgba(24,78,140,.13);background:rgba(255,255,255,.55);font:800 9px/1 var(--text);letter-spacing:.08em;color:#52779e}
  .chat-speed input{width:110px;accent-color:#ef5a23;cursor:pointer}
  .chat-speed b{font:800 10px/1 var(--text);color:#16395f;min-width:34px;text-align:right}
  .rs-auto-badge{position:fixed;right:16px;top:82px;z-index:2147482000;display:flex;align-items:center;gap:8px;padding:8px 11px;border:1px solid rgba(255,110,50,.55);border-radius:12px;background:linear-gradient(150deg,#ff9a3d,#ef5a23);color:#fff;box-shadow:0 8px 22px rgba(239,90,35,.3);font:800 9px/1 var(--text,system-ui);letter-spacing:.04em;cursor:pointer}
  .rs-auto-badge[hidden]{display:none!important}
  .rs-auto-badge b{font-size:10px;letter-spacing:.06em}
  .rs-auto-badge span{font:700 9px/1 var(--text);opacity:.9}
  @keyframes rs-auto-pulse{50%{opacity:.45}}
  @media(max-width:900px){.cg{grid-template-columns:repeat(2,minmax(0,1fr))}.chat-lab-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:620px){.cheat-wrap{padding:0}.cheat-panel{width:100vw;height:100vh;max-height:none;border-radius:0;border:0}.chat-head{padding:14px 14px 9px}.chat-brand b{font-size:20px}.chat-tools{padding:0 14px 9px;gap:6px}.chat-tabs{order:1}.chat-filter{order:2;margin-left:auto}.chat-search{order:3;flex-basis:100%}.chat-body{padding:0 14px 10px}.cg{grid-template-columns:1fr}.chat-foot{padding:8px 14px 12px;flex-wrap:wrap}.chat-log{max-width:100%;flex-basis:100%;order:2}.chat-foot-r{margin-left:0;order:1;width:100%;justify-content:flex-end}.chat-lab-list{grid-template-columns:1fr}.chat-lab-tools{flex-wrap:wrap;padding:0 12px 8px}.chat-lab-tools select{max-width:none;width:100%}.chat-auto{padding:0 14px 9px;gap:7px}.chat-auto-info{order:3;flex-basis:100%;min-width:0}.chat-speed{flex:1;justify-content:flex-end}.chat-speed input{width:80px}.rs-auto-badge{top:66px;right:10px}}
  @media(max-height:560px){.chat-brand small{display:none}.cheat-panel{height:100vh;border-radius:0}.chat-head{padding-top:9px}}
  @media(prefers-reduced-motion:reduce){.cheat-panel,.cheat-backdrop,.chat-lab{transition:none}}
  `;
  document.head.appendChild(style);
  addEventListener('online', () => { if (auto.on) autoSchedule(100); });
  addEventListener('storage', e => {
    if (e.key !== AUTO_KEY) return;
    try {
      const s = JSON.parse(e.newValue || '{}');
      if (s.on === false) { auto.on = false; clearTimeout(autoTimer); autoTimer = 0; autoStandby = false; auto.last = 'Arrêté depuis un autre onglet'; leaseRelease(); autoUI(); }
      else if (s.on !== undefined) { auto.wins = Math.max(auto.wins, Number(s.wins) || 0); autoUI(); }
    } catch (e) { }
  });
  addEventListener('beforeunload', () => leaseRelease(), { once: true });
  restore(); updateChrome(); autoUI();
  applySavedSpeed();
  if (auto.on) setTimeout(() => { if (auto.on) autoSchedule(100); }, 1800);
  window.__reverseCheats = { open, close, toggle, call, reset: resetAll, get active() { return [...active]; }, features: FEATURES, count: FEATURES.length, get auto() { return { ...auto }; }, setAuto, speed: setSpeed, startAuto: startAutoPreset, safety: AUTO_SAFETY };
})();
