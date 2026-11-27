// features.js: what is on and what is off, in ONE list (storm-release-1117). The first block works on the pinned live
// lobby (7c9da7bb) today. R7 (17 Nov): the release-1 block is ON and needs the plaza lobby candidate
// (storm-release-1117/plaza/candidate-lobby.mjs) deployed with this menu; the station needs the presence Worker as well
// (PLAZA.md). An off feature is not loaded and not half working.
export const FEATURES = {
  // ---- on the pinned live lobby
  trades: true,           // trade offers between friends (/api/trades*)
  customGames: true,      // the Custom mode (customRooms on: the room-code game; off: a friend challenge, first to 3)
  localReplays: true,     // replays kept on this device and watched in the Storm viewer (watch.html), as in menu-game
  serverReplays: true,    // R16: replays the lobby keeps (Watch in Career, Share, /?replay=<code> signed out, staff from a
                          // report: /?replay-match=<id>), played in the same viewer (watch.html + replay.html)
  drills: true,          // the build's own practice courses: Four coins, Barrier clip, Three-lane coins
  levelCodes: false,      // level codes in Practice: REMOVED (qpage, owner 25 Nov: "no just remove this entirely"); the Practice
                          // panel has no Levels block any more and play.js plays no level code with this off
  discord: true,         // R16: "Link Discord" in Profile settings, the reset link on sign-in, Discord badges; OFF until the
                          // Discord bot and the lobby's Discord part are deployed (discord/page/INTEGRATE.md)
  hubKeys: true,          // 18 Nov: Jump, Run, Cursor and Mouse look of the lobby can be changed in Settings (the game's HubKeys receiver, sealed build 3)
  lobbyDuel: true,        // R29 (18 Nov): a 1v1 invite to ANY player in the lobby (plaza-duel.js; page only, needs plaza + customRooms).
                          // OFF in the release package (release/make.mjs) until test/lobby-duel.browser.mjs is green
  rivalGhost: true,       // R36 (19 Nov, owner: "seeing players in game"): the opponent drawn as a ghost in a 1v1 round (play.js;
                          // the game's StormRivals). OFF in the release package (release/make.mjs) until the owner says
  cameraSide: true,       // 19 Nov: was the Settings switch "Camera shake on lane change" (the game's SetCameraSide, build 6 and
                          // later). qpage (25 Nov): no switch of its own any more: the one "Camera shake" switch (cameraShake)
                          // sends SetCameraSide too. Kept because release/make.mjs sets it.
  cameraShake: true,      // 19 Nov (owner: "remove all the shaking ... a setting where that turns off"): Settings switch
                          // "Camera shake" (qpage: the game's SetCameraShake and SetCameraSide; was "Screen shake", the build
                          // AFTER 7). OFF in the release package until that build is live (release/make.mjs)
  cardAuras: true,        // 20 Nov: auras on the match cards (play.js gxPlayer). OFF in the release package until the owner
                          // approves how they look (release/make.mjs)
  fxToggles: true,       // R45, 20 Nov (owner: "even more things to be gone with the use of settings like weather particles"):
                          // Settings switches Weather / Speed lines and the Time of day row (qpage, 25 Nov: Weather = the game's
                          // SetWeather + SetLightning, Speed lines = SetSpeedLines: the build AFTER 8; Time of day = LevelLook;
                          // Lightning and Sky extras are no switches any more). OFF in the release package until that build is live
  staffPerks: true,       // R46, 20 Nov (owner: moderators fly and get a staff emote in the lobby, not announced): for an account the
                          // lobby flags (GET /api/me isModerator) the Fly key and the Celebrate key in the lobby (plaza-station.js);
                          // the celebration others start is shown to everyone. Needs the game's HubFly / HubStaff / HubCelebrate
                          // (build 10) and the presence Worker with the staff claim: OFF in the release package until then
  french: true,           // R55, 21 Nov (owner: "the website goes to french if the user is detected as french ... something that lets you change language"):
                          // i18n.js + i18n-fr.js: French when the browser's first language is French, a Settings switch English / Francais that
                          // wins once picked. Page only (no lobby change). OFF in the release package (release/make.mjs) until the owner says: --on french
  radio: true,            // R16: the radio (radio-mount.js, radio/); the PLAYER's Settings switch "Radio" starts OFF
  // ---- R7 (owner, 17 Nov: "why cant i change my username anymore"): ON. These need the PLAZA LOBBY CANDIDATE
  // (storm-release-1117/plaza/candidate-lobby.mjs: the live lobby + the release-1 additions that need no match server).
  // That lobby must be deployed WITH this menu; on the unchanged live lobby these screens get the lobby's 404/400.
  firstToN: true,         // "first to 1..10" on a friend challenge (winsRequired on POST /api/challenges)
  rename: true,           // rename yourself in Profile settings (POST /api/profile/username; once in 30 days)
  headSlot: true,         // the Hat row in the Locker and hats in the Shop (slot 'head' on /api/shop/equip)
  newShopItems: true,     // the release-1 capes, auras and hats with a countdown (shop mark own-1-shop, picked up by api.js)
  chatBetweenRounds: true, // match chat while a series runs (the candidate allows it for every series; same limits)
  // ---- the walk-around station: needs the presence Worker rs-presence too (not deployed). OFF here, ON in the local
  // preview (dev-server.mjs serves this file with both on). PLAZA.md.
  plaza: true,           // the station with other players (plaza-station.js; GET /api/presence/ticket, /presence)
  plazaReports: true,    // Report on a player's card in the station (POST /api/reports/plaza, with the sealed chat log)
  // ---- own-game lobby only (needs the own match server): OFF
  seriesReplays: false,   // series replays re-run from keys (/api/series/:id/replay)
  // ---- out (owner) or not on any lobby
  textures: false,        // the Textures tab: taken out (owner)
  pictures: false,        // profile pictures: taken out (owner)
  pass: false,            // RS Pass (R16: pass-mount.js, pass.js): OFF = the "Soon" card. Needs the lobby with the pass
                          // (joined/candidate-lobby-with-pass.mjs) and PASS_ENABLED=on; the local preview turns it on
  watching: false,        // watching a match live: off (owner)
  voice: true,           // R16: voice through the relay (voice-relay.js, session.js V, voice-mount.js): OFF until the voice
                          // lobby part (VOICE_RELAY=on), the relay key and the presence patch are deployed (voice/INTEGRATE.md)
  plazaVoice: true,      // R35 (19 Nov): voice in the walk-around lobby (voice-relay.js mountPlazaVoice; needs `voice` and `plaza` on,
                          // and PRESENCE_VOICE=on on the presence Worker rs-presence). OFF in the release until then: --on plazaVoice
  customRooms: true,    // Custom = rooms by code, first to 1..10, Normal/Blitz (custom.js, /api/custom). OFF until a lobby with the
                          // custom part is live (joined/candidate-lobby.mjs); the local preview turns it on with --joined (R16)
  twoVsTwo: false,        // 2v2: the lobby has 2-player matches only
  market: false,          // the Market tab ("Soon")
  paidUnban: true,       // R34 (19 Nov): "Unban this account — $5" on the sign-in card of a banned account (paid-unban.js). OFF until the
                          // lobby with storm-release-1117/unban (PAID_UNBAN=on) is live; off, the sign-in card is today's
};
export const on = (name) => FEATURES[name] === true;
