// Base wearable IDs, including past rotations and grant-only items. The joined
// catalog test compares every slot to the server and checks older releases.
import { characterOf, numberOf } from './characters.js';

const slots = {"back":["none","cape","eclipse","portal","night-black","night-white","tinso-gold","podium-gold","podium-silver","japan-neon","godsave","clover","storm-bolt","ember","frost","thunderhead","last-train","aurora","lighthouse","nebula","glitch","night-line","deep-reef","big-swell","first-snow","magma-core","prism","starfall"],"aura":["none","bat-black","sakura","lane-echo","step-ripple","snow-globe","rail-sparks","astral"],"trail":["none","lane-echo","step-ripple","rail-sparks"],"head":["none","storm-crown","signal-helmet","coin-halo","rail-spike-crown","pulse-cans","lightning-rod","night-conductor","gale-beanie","headless","headless-holly"]};

export function recordedItem(slot, value) {
  if (slot === 'back' && value === 'wings') return 'eclipse';
  return slots[slot].includes(value) ? value : 'none';
}

export function recordedLook(look) {
  const back = recordedItem('back', look?.back);
  const head = recordedItem('head', look?.head);
  let aura = recordedItem('aura', look?.aura);
  let trail = recordedItem('trail', look?.trail);
  if (aura !== 'none' && slots.trail.includes(aura)) {
    if (trail === 'none') trail = aura;
    aura = 'none';
  }
  return { back, aura, trail, head, character: characterOf(numberOf(look?.character)) };
}
