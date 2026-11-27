// cheat-features.js: the 300 entries behind the ² menu. The menu (cheats.js) is only the face: every entry here has an
// effect on the page, the Wav pack or the local backend. Bot presets call /api/cheats, World entries change classes and
// CSS on #world / the UI, and Audio entries use window.__sfx (page-sound.js).
(() => {
  const features = [];
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const add = (f) => { if (!f.id) f.id = 'f-' + String(features.length + 1); features.push(f); return f; };
  const action = (group, section, name, desc, run) => add({ group, section, name, desc, kind: 'action', ...run });
  const toggle = (group, section, name, desc, css, extra = {}) => {
    const id = extra.id || ('t-' + slug(section + '-' + name));
    add({ group, section, name, desc, kind: 'toggle', id, className: id, css, ...extra });
  };

  // ------------------------------------------------------------------ Auto-Bot + contrôles (74)
  // A preset starts the client-side loop in cheats.js: it asks the local API for the match, wins it (forceWin writes
  // 999 999 m), then queues the next bot. The 30 manual controls below still expose every match action one by one.
  const AUTO_RATINGS = [600, 900, 1200, 1800, 2500, 3200];
  const AUTO_MODES = [['normal', 'Normal'], ['blitz', 'Blitz'], ['coins', 'Coins'], ['arena', 'Arène']];
  for (const rating of AUTO_RATINGS) for (const [mode, label] of AUTO_MODES) {
    action('bot', 'Auto-Bot', `Auto-Bot ${rating} · ${label}`,
      `Le bot joue à ta place en ${label.toLowerCase()} contre une IA ${rating} Elo : il enchaîne les matchs et gagne instantanément.`,
      { do: 'special', payload: { auto: { rating, mode: mode === 'arena' ? 'normal' : mode } } });
  }
  for (const name of ['Nova', 'Echo', 'Mako', 'Rook', 'Vega', 'Kite', 'Onyx', 'Lumen']) {
    action('bot', 'Auto-Bot nommé', `${name} · Auto-Bot`,
      `L’auto-bot prend le compte et enchaîne les victoires contre ${name}, sans toucher au clavier.`,
      { do: 'special', payload: { auto: { rating: 1800, mode: 'normal', name } } });
  }
  for (const [speed, slabel] of [[.5, '0,5×'], [1, '1×'], [1.5, '1,5×'], [2.5, '2,5×']]) for (const target of [500, 1500, 5000]) {
    action('bot', 'Auto-Bot · réglages', `IA ${slabel} · cible ${target} m`,
      `L’auto-bot enchaîne les duels avec une IA à ${slabel} qui termine à ${target} m.`,
      { do: 'special', payload: { auto: { rating: 1500, mode: 'normal', botSpeed: speed, target } } });
  }
  const botControls = [
    ['Gagner le duel', 'Termine le match actif en victoire.', { do: 'cheat', payload: { action: 'win' } }],
    ['Passer le compte à rebours', 'Démarre la manche active maintenant.', { do: 'cheat', payload: { action: 'skip' } }],
    ['Quitter la file', 'Retire la recherche de match en cours.', { do: 'cheat', payload: { action: 'cancel-queue' } }],
    ['Fermer le match actif', 'Annule le match et revient au lobby.', { do: 'cheat', payload: { action: 'leave-match' } }],
    ['Accepter le match', 'Accepte la carte de match affichée.', { do: 'cheat', payload: { action: 'accept' } }],
    ['Voter Normal', 'Envoie un vote Normal au match.', { do: 'cheat', payload: { action: 'vote', mode: 'normal' } }],
    ['Voter Blitz', 'Envoie un vote Blitz au match.', { do: 'cheat', payload: { action: 'vote', mode: 'blitz' } }],
    ['Infos du match', 'Affiche l’état du match actif.', { do: 'cheat', payload: { action: 'match-info' } }],
    ['File Normal', 'Rejoint la file classée normale.', { do: 'cheat', payload: { action: 'queue', mode: 'normal' } }],
    ['File Blitz', 'Rejoint la file classée Blitz.', { do: 'cheat', payload: { action: 'queue', mode: 'blitz' } }],
    ['File Coins', 'Rejoint la file Coins.', { do: 'cheat', payload: { action: 'queue', mode: 'coins' } }],
    ['File automatique', 'Rejoint la file « any » (le mode est voté).', { do: 'cheat', payload: { action: 'queue', mode: 'any' } }],
    ['Voir les ghosts', 'Charge les fantômes SQLite de tes runs.', { do: 'cheat', payload: { action: 'ghosts' } }],
    ['Classement local', 'Ouvre le classement du serveur local.', { do: 'panel', payload: 'leaderboard' }],
    ['Locker', 'Ouvre les 96 cosmétiques possédés.', { do: 'panel', payload: 'locker' }],
    ['Bot gelé', 'Met le bot actif à vitesse minimale.', { do: 'bot-options', payload: { speed: .1, target: 1 } }],
    ['Bot normal', 'Remet le bot actif à vitesse normale.', { do: 'bot-options', payload: { speed: 1, target: 0 } }],
    ['Bot qui chute', 'Fait chuter le bot actif à 10 m.', { do: 'bot-options', payload: { crash: true, target: 10 } }],
    ['Bot turbo', 'Passe le bot actif à 2.5×.', { do: 'bot-options', payload: { speed: 2.5 } }],
    ['Bot lent', 'Passe le bot actif à 0.5×.', { do: 'bot-options', payload: { speed: .5 } }],
    ['Cible bot 100 m', 'Le bot actif termine à 100 m.', { do: 'bot-options', payload: { target: 100 } }],
    ['Cible bot 1 000 m', 'Le bot actif termine à 1 000 m.', { do: 'bot-options', payload: { target: 1000 } }],
    ['Cible bot 5 000 m', 'Le bot actif termine à 5 000 m.', { do: 'bot-options', payload: { target: 5000 } }],
    ['Délai bot 0 ms', 'Le bot actif démarre sans délai.', { do: 'bot-options', payload: { delay: 0 } }],
    ['Délai bot 1,5 s', 'Retarde le bot actif de 1,5 s.', { do: 'bot-options', payload: { delay: 1500 } }],
    ['Délai bot 5 s', 'Retarde le bot actif de 5 s.', { do: 'bot-options', payload: { delay: 5000 } }],
    ['Duel normal direct', 'Un bot 1500 Elo, une manche, tout de suite.', { do: 'cheat', payload: { action: 'queue-bot', mode: 'normal', botRating: 1500, winsRequired: 1, instant: true } }],
    ['Duel Blitz direct', 'Un bot 1500 Elo en Blitz, une manche.', { do: 'cheat', payload: { action: 'queue-bot', mode: 'blitz', botRating: 1500, winsRequired: 1, instant: true } }],
    ['Duel Coins direct', 'Un bot 1500 Elo en mode Coins.', { do: 'cheat', payload: { action: 'queue-bot', mode: 'coins', botRating: 1500, winsRequired: 1, instant: true } }],
    ['Code source', 'Ouvre le dépôt GitHub du projet.', { do: 'url', payload: 'https://github.com/reverse-surfers/reverse-surfers' }],
  ];
  botControls.forEach(([name, desc, run]) => action('bot', 'Contrôles', name, desc, run));

  // ------------------------------------------------------------------ World: 26 speed presets
  // The game page scales performance.now in its own iframe: Unity's frame delta changes at once, so 0.5× is real slow
  // motion and 2× is real fast-forward without a C# method. The slider at the top of the menu is the continuous control.
  const SPEEDS = [.1, .2, .25, .3, .4, .5, .6, .75, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4, 5, 6, 7.5, 8, 10];
  for (const speed of SPEEDS) action('world', 'Vitesse du jeu', `Vitesse ${String(speed).replace('.', ',')}×`,
    `Règle l’horloge du jeu à ${speed}× : ${speed < 1 ? 'ralenti réel' : speed === 1 ? 'vitesse normale' : 'accélération réelle'}.`,
    { do: 'speed', payload: speed });

  // ------------------------------------------------------------------ World: 60 palettes
  const THEMES = [
    ['Aurore', 'hue-rotate(95deg) saturate(1.28)', '#7ff5d4'],
    ['Coucher de soleil', 'hue-rotate(-18deg) saturate(1.22) sepia(.12)', '#ffb07a'],
    ['Lagon', 'hue-rotate(150deg) saturate(1.3)', '#63e6ff'],
    ['Magma', 'hue-rotate(-42deg) saturate(1.5)', '#ff7a45'],
    ['Néon', 'hue-rotate(240deg) saturate(1.8)', '#d58cff'],
    ['Mono', 'grayscale(1) contrast(1.06)', '#dbe7f5'],
    ['Sépia', 'sepia(.72) saturate(.85)', '#d6b27a'],
    ['Givre', 'hue-rotate(170deg) saturate(.62) brightness(1.08)', '#bdefff'],
    ['Toxique', 'hue-rotate(70deg) saturate(1.9) contrast(1.04)', '#b8ff62'],
    ['Bonbon', 'hue-rotate(300deg) saturate(1.45)', '#ff9ad5'],
    ['Orage', 'hue-rotate(210deg) saturate(.82) contrast(1.18)', '#8ca6d8'],
    ['Désert', 'sepia(.38) hue-rotate(-10deg) saturate(1.16)', '#e9c58a'],
    ['Océan', 'hue-rotate(185deg) saturate(1.25)', '#65c9ff'],
    ['Forêt', 'hue-rotate(95deg) saturate(1.12)', '#8fe27b'],
    ['Vapeur', 'hue-rotate(260deg) saturate(1.5)', '#ff9cf0'],
    ['Or', 'sepia(.55) saturate(1.4)', '#ffd25f'],
    ['Sang', 'hue-rotate(-30deg) saturate(1.8) contrast(1.1)', '#ff5b62'],
    ['Glace', 'hue-rotate(195deg) saturate(.5) brightness(1.12)', '#d8f5ff'],
    ['Cosmique', 'hue-rotate(225deg) saturate(1.4) contrast(1.08)', '#a99bff'],
    ['Infrarouge', 'hue-rotate(-60deg) saturate(2)', '#ff4d8d'],
  ];
  const STRENGTHS = [['Doux', ''], ['Vif', ' saturate(1.35) contrast(1.08)'], ['Nuit', ' brightness(.7) contrast(1.18)']];
  for (const [theme, base, accent] of THEMES) for (const [tone, extra] of STRENGTHS) {
    const id = `pal-${slug(theme)}-${slug(tone)}`;
    add({ group: 'world', section: 'Palettes du monde', id, name: `${theme} · ${tone}`, desc: `Filtre ${theme.toLowerCase()}, version ${tone.toLowerCase()}.`, kind: 'radio', radio: 'palette', className: id, accent, css: `html.${id} #world{filter:${base}${extra} !important}` });
  }

  // ------------------------------------------------------------------ World: 40 overlays
  const FX = [
    ['scan', 'Scanlines', 'Lignes de balayage rétro.', (s, o) => `${s}{background:repeating-linear-gradient(0deg,rgba(3,13,30,.4) 0 1px,transparent 1px 3px);opacity:${o}}`],
    ['grid', 'Grille', 'Une grille de couloirs lumineuse.', (s, o) => `${s}{background-image:linear-gradient(rgba(120,230,255,.2) 1px,transparent 1px),linear-gradient(90deg,rgba(120,230,255,.2) 1px,transparent 1px);background-size:42px 42px;opacity:${o}}`],
    ['vignette', 'Vignette', 'Assombrit les bords de l’écran.', (s, o) => `${s}{background:radial-gradient(ellipse at center,transparent 42%,rgba(3,12,28,.72) 100%);opacity:${o}}`],
    ['stars', 'Ciel étoilé', 'Des étoiles fixes sur le monde.', (s, o) => `${s}{background-image:radial-gradient(#fff 1px,transparent 1px),radial-gradient(#9fe8ff 1px,transparent 1px);background-size:47px 47px,83px 83px;background-position:12px 10px,32px 48px;opacity:${o}}`],
    ['rain', 'Pluie', 'Une pluie fine et rapide.', (s, o) => `${s}{background:repeating-linear-gradient(105deg,transparent 0 9px,rgba(190,225,255,.5) 9px 10px,transparent 10px 22px);opacity:${o};animation:rsf-rain .65s linear infinite}`],
    ['snow', 'Neige', 'Des flocons qui tombent lentement.', (s, o) => `${s}{background-image:radial-gradient(#fff 1.5px,transparent 2px);background-size:31px 47px;opacity:${o};animation:rsf-snow 7s linear infinite}`],
    ['embers', 'Braises', 'Des particules d’orange qui montent.', (s, o) => `${s}{background-image:radial-gradient(#ffb347 1px,transparent 2px);background-size:37px 53px;opacity:${o};animation:rsf-rise 5s linear infinite}`],
    ['bubbles', 'Bulles', 'Des bulles translucides qui montent.', (s, o) => `${s}{background-image:radial-gradient(circle at 35% 30%,rgba(255,255,255,.8),rgba(120,230,255,.25) 35%,transparent 68%);background-size:67px 67px;opacity:${o};animation:rsf-rise 9s linear infinite}`],
    ['noise', 'Grain', 'Un grain de pellicule discret.', (s, o) => `${s}{background-image:repeating-radial-gradient(circle at 30% 20%,rgba(255,255,255,.12) 0 1px,transparent 1px 3px);opacity:${o}}`],
    ['crt', 'CRT', 'Un vieil écran cathodique.', (s, o) => `${s}{background:repeating-linear-gradient(0deg,rgba(0,0,0,.32) 0 2px,transparent 2px 4px),radial-gradient(ellipse at center,transparent 45%,rgba(0,0,0,.6));opacity:${o};box-shadow:inset 0 0 80px rgba(0,255,230,.18)}`],
    ['letterbox', 'Cinéma', 'Des bandes noires en haut et en bas.', (s, o) => `${s}{box-shadow:inset 0 8vh 0 rgba(0,0,0,.9),inset 0 -8vh 0 rgba(0,0,0,.9);opacity:${o}}`],
    ['fog', 'Brume', 'Une brume lumineuse au sol.', (s, o) => `${s}{background:linear-gradient(0deg,rgba(210,235,255,.38),transparent 44%);opacity:${o};filter:blur(1px)}`],
    ['prism', 'Prisme', 'Des couleurs additives sur les bords.', (s, o) => `${s}{background:linear-gradient(100deg,rgba(255,0,120,.2),transparent 35%,transparent 65%,rgba(0,220,255,.2));mix-blend-mode:screen;opacity:${o}}`],
    ['bloom', 'Bloom', 'Un halo lumineux au centre.', (s, o) => `${s}{background:radial-gradient(circle at 50% 46%,rgba(255,255,255,.3),transparent 46%);mix-blend-mode:screen;opacity:${o}}`],
    ['speed', 'Traînées', 'Des lignes de vitesse sur les côtés.', (s, o) => `${s}{background:repeating-linear-gradient(90deg,transparent 0 8%,rgba(255,255,255,.18) 8% 8.5%,transparent 8.5% 17%);opacity:${o};animation:rsf-pan 1.1s linear infinite}`],
    ['heat', 'Chaleur', 'Une vague de chaleur orange.', (s, o) => `${s}{background:radial-gradient(ellipse at 50% 100%,rgba(255,130,40,.45),transparent 62%);mix-blend-mode:screen;opacity:${o}}`],
    ['hex', 'Hexagones', 'Un maillage technique discret.', (s, o) => `${s}{background-image:repeating-linear-gradient(60deg,transparent 0 24px,rgba(130,240,255,.14) 24px 25px),repeating-linear-gradient(-60deg,transparent 0 24px,rgba(130,240,255,.14) 24px 25px);opacity:${o}}`],
    ['dot', 'Trame de points', 'Une trame de points lumineux.', (s, o) => `${s}{background-image:radial-gradient(rgba(180,245,255,.5) 1px,transparent 1px);background-size:18px 18px;opacity:${o}}`],
    ['spotlight', 'Projecteur', 'Un projecteur sur le surfeur.', (s, o) => `${s}{background:radial-gradient(ellipse at 50% 55%,transparent 18%,rgba(2,10,25,.68) 72%);opacity:${o}}`],
    ['glitch', 'Glitch', 'Des bandes de corruption numériques.', (s, o) => `${s}{background:linear-gradient(90deg,transparent 0 22%,rgba(255,0,90,.22) 22% 24%,transparent 24% 58%,rgba(0,220,255,.2) 58% 60%,transparent 60%);background-size:100% 11px;opacity:${o};animation:rsf-glitch 8s steps(1) infinite}`],
  ];
  for (const [key, name, desc] of FX) for (const strong of [false, true]) {
    const id = `fx-${key}-${strong ? 'fort' : 'doux'}`;
    const opacity = strong ? .72 : .34;
    add({ group: 'world', section: 'Effets d’écran', id, name: `${name} · ${strong ? 'fort' : 'doux'}`, desc, kind: 'toggle', id, className: id, fx: id, css: FX.find(x => x[0] === key)[3](`#rsf-fx .rsf-layer[data-fx="${id}"]`, opacity) });
  }

  // ------------------------------------------------------------------ World: 30 HUD tweaks
  const HUD = [
    ['Masquer la barre du haut', 'header.top{display:none!important}', 'hud-hide-top'],
    ['Masquer le compteur en ligne', '.chip.online{display:none!important}', 'hud-hide-online'],
    ['Masquer les notifications', '.right [data-open="notifications"]{display:none!important}', 'hud-hide-bell'],
    ['Masquer les réglages', '.right [data-open="settings"]{display:none!important}', 'hud-hide-settings'],
    ['Masquer le compte', '.me{display:none!important}', 'hud-hide-me'],
    ['Masquer le menu', 'nav.menu{display:none!important}', 'hud-hide-menu'],
    ['Masquer le rang', '#ui .rank{display:none!important}', 'hud-hide-rank'],
    ['Masquer Play', '#ui .play{display:none!important}', 'hud-hide-play'],
    ['Masquer les pièces', '#rs-coins-hud{display:none!important}', 'hud-hide-coins'],
    ['Masquer Explorer', '.hub-explore{display:none!important}', 'hud-hide-explore'],
    ['Masquer Pause', '#pausebtn{display:none!important}', 'hud-hide-pause'],
    ['Masquer la saison', '.brand .season{display:none!important}', 'hud-hide-season'],
    ['Masquer le code source', '.source-code{display:none!important}', 'hud-hide-source'],
    ['Menu compact', 'nav.menu{gap:0!important} nav.menu button{padding:5px 18px!important} nav.menu button span{font-size:27px!important}', 'hud-compact'],
    ['Menu géant', 'nav.menu button span{font-size:42px!important}', 'hud-giant'],
    ['Menu centré', 'nav.menu{left:50%!important;transform:translate(-50%,-46%)!important}', 'hud-center-menu'],
    ['Police mono', 'body,button,input{font-family:ui-monospace,SFMono-Regular,Consolas,monospace!important}', 'hud-mono'],
    ['Police display', '.menu button span,.playbtn,.me b{font-family:var(--display)!important}', 'hud-display'],
    ['Contraste élevé', 'html{--navy:#00142e!important} .glass,.chip,.me{background:rgba(255,255,255,.92)!important}', 'hud-contrast'],
    ['Thème or', 'html{--gold1:#ffd25f!important;--gold2:#f6a623!important}', 'hud-gold'],
    ['Thème bleu', 'html{--blue:#1b6eff!important;--edge:rgba(27,110,255,.35)!important}', 'hud-blue'],
    ['Masquer les badges', '.name-badges{display:none!important}', 'hud-no-badges'],
    ['Masquer les pseudos', '.player-label{display:none!important}', 'hud-no-names'],
    ['Masquer le HUD de distance', '#hud .dist{display:none!important}', 'hud-no-dist'],
    ['Masquer le score adverse', '.run-hud .opponent-score{display:none!important}', 'hud-no-opponent'],
    ['Masquer tout le HUD', '#hud{display:none!important}', 'hud-no-hud'],
    ['Masquer le décor', '#world{display:none!important}', 'hud-no-world'],
    ['Sans flou', '.glass,.chip,.me,#panel{backdrop-filter:none!important}', 'hud-no-blur'],
    ['Masquer le logo', '#logo{display:none!important}', 'hud-no-logo'],
    ['Menu à droite', 'nav.menu{left:auto!important;right:40px!important}', 'hud-menu-right'],
  ];
  HUD.forEach(([name, css, id]) => toggle('world', 'Interface', name, 'Modifie l’habillage de l’interface, sans toucher aux règles.', `html.${id} ${css}`, { id }));

  // ------------------------------------------------------------------ World: 20 game controls
  const GAME = [
    ['Météo active', 'Remet la pluie, la neige et les éclairs.', { do: 'pref', payload: { key: 'weather', value: true } }],
    ['Météo coupée', 'Supprime la météo et les éclairs.', { do: 'pref', payload: { key: 'weather', value: false } }],
    ['Camera shake active', 'Remet le tremblement de caméra.', { do: 'pref', payload: { key: 'cameraShake', value: true } }],
    ['Camera shake coupée', 'Supprime tous les tremblements.', { do: 'pref', payload: { key: 'cameraShake', value: false } }],
    ['Speed lines actives', 'Remet les lignes de vitesse.', { do: 'pref', payload: { key: 'speedLines', value: true } }],
    ['Speed lines coupées', 'Supprime les lignes de vitesse.', { do: 'pref', payload: { key: 'speedLines', value: false } }],
    ['Qualité Auto', 'Laisse le budget de rendu décider.', { do: 'pref', payload: { key: 'quality', value: 'auto' } }],
    ['Qualité High', 'Force le rendu haute qualité.', { do: 'pref', payload: { key: 'quality', value: 'high' } }],
    ['Qualité Low', 'Force le rendu basse qualité.', { do: 'pref', payload: { key: 'quality', value: 'low' } }],
    ['Qualité Potato', 'Le mode le plus léger de la page.', { do: 'pref', payload: { key: 'quality', value: 'potato' } }],
    ['Toujours jour', 'Verrouille le ciel de jour.', { do: 'game', payload: { method: 'timeOfDay', value: 'day' } }],
    ['Toujours nuit', 'Verrouille le ciel de nuit.', { do: 'game', payload: { method: 'timeOfDay', value: 'night' } }],
    ['Temps changeant', 'Rend le cycle jour/nuit normal.', { do: 'game', payload: { method: 'timeOfDay', value: 'changing' } }],
    ['Rivaux : ghost', 'Affiche l’adversaire en fantôme.', { do: 'pref', payload: { key: 'rivals', value: 'ghost' } }],
    ['Rivaux : off', 'Cache complètement l’adversaire.', { do: 'pref', payload: { key: 'rivals', value: 'off' } }],
    ['Freeze ON', 'Met le jeu en pause.', { do: 'game', payload: { method: 'freeze', value: true } }],
    ['Freeze OFF', 'Reprend le jeu.', { do: 'game', payload: { method: 'freeze', value: false } }],
    ['Résolution 100 %', 'Rendu à la résolution native.', { do: 'pref', payload: { key: 'resolution', value: 100 } }],
    ['Résolution 75 %', 'Rendu à 75 %.', { do: 'pref', payload: { key: 'resolution', value: 75 } }],
    ['Résolution 50 %', 'Rendu à 50 % pour les petites machines.', { do: 'pref', payload: { key: 'resolution', value: 50 } }],
  ];
  GAME.forEach(([name, desc, run]) => action('world', 'Monde & jeu', name, desc, run));

  // ------------------------------------------------------------------ World: 20 audio actions
  const AUDIO = [
    ['Pack Wav ON/OFF', 'Coupe ou remet les sons de course Wav.', { do: 'special', payload: 'toggle-pack' }],
    ['Son du jeu ON/OFF', 'Muet / son, comme le bouton des réglages.', { do: 'special', payload: 'toggle-audio' }],
    ['Volume 100 %', 'Remet le volume au maximum.', { do: 'pref', payload: { key: 'volume', value: 100 } }],
    ['Volume 50 %', 'Volume à mi-course.', { do: 'pref', payload: { key: 'volume', value: 50 } }],
    ['Volume 0 %', 'Coupe le volume sans désactiver le son.', { do: 'pref', payload: { key: 'volume', value: 0 } }],
    ['Saut Wav', 'Écoute le nouveau son de saut.', { do: 'sound', payload: { pack: 'jump' } }],
    ['Roulade Wav', 'Écoute le nouveau son de roulade.', { do: 'sound', payload: { pack: 'roll' } }],
    ['Pièce Wav', 'Écoute le nouveau son de pièce.', { do: 'sound', payload: { pack: 'coin' } }],
    ['Chute Wav', 'Écoute le nouveau son de chute.', { do: 'sound', payload: { pack: 'crash' } }],
    ['Atterrissage Wav', 'Écoute le nouveau son d’atterrissage.', { do: 'sound', payload: { pack: 'land' } }],
    ['Match trouvé Wav', 'Écoute le pop de match trouvé.', { do: 'sound', payload: { pack: 'match' } }],
    ['Montée de rang Wav', 'Écoute la fanfare de progression.', { do: 'sound', payload: { pack: 'rankup' } }],
    ['Click Wav', 'Écoute le click d’interface.', { do: 'sound', payload: { pack: 'swish' } }],
    ['UI tap Wav', 'Écoute le tap original.', { do: 'sound', payload: { file: 'audio/_unaddressed/hero_gui_tap.wav' } }],
    ['UI ouverture Wav', 'Écoute l’ouverture de réglages.', { do: 'sound', payload: { file: 'viewconfigs/_unaddressed/ui_settings_open.wav' } }],
    ['Victoire Wav', 'Écoute le stinger de victoire.', { do: 'sound', payload: { file: 'slices/_unaddressed/podium_stingers_win.wav' } }],
    ['Défaite Wav', 'Écoute le stinger de défaite.', { do: 'sound', payload: { file: 'slices/_unaddressed/podium_stingers_lose.wav' } }],
    ['Sound Lab', 'Ouvre les 187 WAV du dossier wav/.', { do: 'special', payload: 'sound-lab' }],
    ['Charger tout le pack', 'Précharge les douze sons de course.', { do: 'special', payload: 'preload-pack' }],
    ['État du pack', 'Affiche les sons chargés et le mode actif.', { do: 'special', payload: 'pack-status' }],
  ];
  AUDIO.forEach(([name, desc, run]) => action('world', 'Audio & Wav', name, desc, run));

  // ------------------------------------------------------------------ World: 30 account / system actions
  const SYSTEM = [
    ['Débloquer 96 cosmétiques', 'Possède tous les objets et 999 999 pièces.', { do: 'cheat', payload: { action: 'unlock' }, close: true }],
    ['+1 000 pièces', 'Ajoute 1 000 pièces au wallet.', { do: 'cheat', payload: { action: 'coins', amount: 1000 } }],
    ['+10 000 pièces', 'Ajoute 10 000 pièces au wallet.', { do: 'cheat', payload: { action: 'coins', amount: 10000 } }],
    ['+100 000 pièces', 'Ajoute 100 000 pièces au wallet.', { do: 'cheat', payload: { action: 'coins', amount: 100000 } }],
    ['+999 999 pièces', 'Remplit le wallet au maximum.', { do: 'cheat', payload: { action: 'coins', amount: 999999 } }],
    ['Grand Champion', 'Passe le compte à 9 999 Elo et 999 victoires.', { do: 'cheat', payload: { action: 'rank' }, close: true }],
    ['Locker', 'Ouvre les cosmétiques.', { do: 'panel', payload: 'locker' }],
    ['Shop', 'Ouvre la boutique.', { do: 'panel', payload: 'shop' }],
    ['Classement', 'Ouvre le classement local.', { do: 'panel', payload: 'leaderboard' }],
    ['Carrière', 'Ouvre la carrière et les replays.', { do: 'panel', payload: 'career' }],
    ['Rangs', 'Ouvre la table des rangs.', { do: 'panel', payload: 'ranks' }],
    ['Amis', 'Ouvre les amis et demandes.', { do: 'panel', payload: 'friends' }],
    ['Réglages', 'Ouvre les réglages du jeu.', { do: 'panel', payload: 'settings' }],
    ['Profil', 'Ouvre ton profil.', { do: 'panel', payload: 'profile' }],
    ['Practice', 'Ouvre le choix des parcours.', { do: 'panel', payload: 'practice' }],
    ['Notifications', 'Ouvre la cloche.', { do: 'panel', payload: 'notifications' }],
    ['Ghosts SQLite', 'Liste les fantômes enregistrés.', { do: 'cheat', payload: { action: 'ghosts' } }],
    ['Test vocal local', 'Vérifie les credentials WebRTC.', { do: 'cheat', payload: { action: 'voice' } }],
    ['Code source', 'Ouvre GitHub.', { do: 'url', payload: 'https://github.com/reverse-surfers/reverse-surfers' }],
    ['Copier le lien source', 'Copie l’URL GitHub.', { do: 'special', payload: 'copy-source' }],
    ['Recharger la page', 'Recharge le jeu et le menu.', { do: 'special', payload: 'reload' }],
    ['Plein écran', 'Bascule le plein écran du navigateur.', { do: 'special', payload: 'fullscreen' }],
    ['Réinitialiser les cheats', 'Efface les effets et toggles du menu.', { do: 'special', payload: 'reset' }],
    ['Copier mon pseudo', 'Copie ton nom de compte.', { do: 'special', payload: 'copy-name' }],
    ['Copier mon ID', 'Copie ton identifiant local.', { do: 'special', payload: 'copy-id' }],
    ['Démuter le chat', 'Efface le mute local du chat.', { do: 'special', payload: 'unmute-chat' }],
    ['Ouvrir Discord', 'Ouvre l’invitation Discord.', { do: 'url', payload: 'https://discord.gg/PJYvUd7usb' }],
    ['Rafraîchir le compte', 'Recharge les données du compte.', { do: 'special', payload: 'refresh-me' }],
    ['Fermer le menu', 'Ferme ce panneau.', { do: 'special', payload: 'close' }],
    ['Tout désactiver', 'Coupe tous les effets World actifs.', { do: 'special', payload: 'clear-world' }],
  ];
  SYSTEM.forEach(([name, desc, run]) => action('world', 'Compte & système', name, desc, run));

  const css = features.filter(f => f.css).map(f => f.css).join('\n') + `
#rsf-fx{position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden;display:none}
#rsf-fx.on{display:block}
#rsf-fx .rsf-layer{position:absolute;inset:0;pointer-events:none}
@keyframes rsf-rain{to{background-position:-80px 120px}}
@keyframes rsf-snow{to{background-position:20px 470px}}
@keyframes rsf-rise{to{background-position:20px -420px}}
@keyframes rsf-pan{to{background-position:160px 0}}
@keyframes rsf-glitch{0%,88%,100%{transform:none}90%{transform:translateX(3px)}92%{transform:translateX(-4px)}94%{transform:none}}`;
  if (features.length !== 300) console.warn('cheat features:', features.length, '(expected 300)');
  window.__cheatFeatures = { features, css, count: features.length };
})();
