// characters.js: the lobby keeps a player's character as a number 0..15 (POST /api/shop/skin). The menu has 12
// characters, by name. This is the ONE fixed table between the two (NEW: decided by helper F1 on 2026-11-16; the
// number is the place in the menu's own list). Never reorder it: a saved number would point at another character.
// A player with an old number 0..11 from the old game sees the character at that place (what the old numbers meant
// is not known). Numbers 12..15 have no character yet: they show Nova until the player picks one.
export const CHARACTERS = [
  ['nova', 'Nova'], ['dash', 'Dash'], ['pulse', 'Pulse'], ['ace', 'Ace'], ['scout', 'Scout'], ['finn', 'Finn'],
  ['grim', 'Grim'], ['ghoul', 'Ghoul'], ['remy', 'Remy'], ['milo', 'Milo'], ['hex', 'Hex'], ['moss', 'Moss'],
];
export const characterOf = (n) => (Number.isInteger(n) && n >= 0 && n < CHARACTERS.length ? CHARACTERS[n][0] : 'nova');
export const numberOf = (id) => { const i = CHARACTERS.findIndex(([c]) => c === id); return i < 0 ? 0 : i; };
export const characterName = (id) => (CHARACTERS.find(([c]) => c === id) || CHARACTERS[0])[1];
