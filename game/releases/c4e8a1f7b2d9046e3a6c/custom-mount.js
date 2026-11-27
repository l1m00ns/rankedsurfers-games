// custom-mount.js (R16): the room-code Custom game (custom.js, R13) loads only while features.js customRooms is on (it needs
// a lobby with the custom part). Off: Custom stays the friend challenge (play.js) and nothing of custom.js runs.
import { on } from './features.js';
if (on('customRooms')) import('./custom.js').catch((e) => console.error('custom', e));
