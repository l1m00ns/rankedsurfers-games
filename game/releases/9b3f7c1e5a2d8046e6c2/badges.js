// Player-name badges use the same public metadata and artwork as the existing site. The data comes from the lobby
// (player objects: seasonBadges, isCreator, isSupporter, role; the pumpkin list through api.js).
import { api } from './api.js';
import { on } from './features.js';
const DISCORD_ON = on('discord');
import { passBadge, passNameStyle, passNameClass } from './pass.js';   // R16 (pass/screens/INTEGRATE.md 5): only while features.js pass is on
const PASS_ON = on('pass');   // R16: Discord badges (discord/page/INTEGRATE.md 4), only while the switch is on
const TEAM_IDS = new Set(["701100a6-bc81-46d2-8367-6ac2dcd35a74","420eac4f-d2d4-4694-bb33-8422a4bf34a1"]);
const NITRO_IDS = new Set(["420eac4f-d2d4-4694-bb33-8422a4bf34a1"]);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let serial = 0;
let pumpkin = { ids: new Set(), from: 0, until: 0, skew: 0 };
export function setSeasonalBadges(data) {
  pumpkin = { ids: new Set(Array.isArray(data?.ids) ? data.ids : []), from:Number(data?.from)||0, until:Number(data?.until)||0, skew:(Number(data?.now)||Date.now())-Date.now() };
}
export async function refreshSeasonalBadges() {
  try {
    setSeasonalBadges(await api.pumpkin());
  } catch {}
}
export function badgeSnapshot(player = {}) {
  const snapshot = {};
  for(const key of ['id','role','anonymous','isModerator','isCreator','isSupporter','isTopSupporter','isTeam','isNitro','badges','seasonBadges','discordBadges']) {   // R50: + discordBadges (the RS Client gem on match cards and the run HUD)
    if(player[key] !== undefined) snapshot[key] = player[key];
  }
  return snapshot;
}
const svg=(label,body,cls='')=>'<svg class="'+cls+'" width="16" height="16" viewBox="0 0 20 20" role="img" aria-label="'+escapeHTML(label)+'"><title>'+escapeHTML(label)+'</title>'+body+'</svg>';
const check=label=>'<svg class="'+(label==='Moderator'?'moderator-badge':'creator-badge')+'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="'+label+'"><title>'+label+'</title><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>';
function team() {
  const id='rsTeamHud'+ ++serial;
  return '<svg class="rs-team-badge" viewBox="-10 200 1220 820" width="19" height="13" role="img" aria-label="Reverse Surfers team"><title>Reverse Surfers team</title><defs><linearGradient id="'+id+'" x1="0" y1="225" x2="1200" y2="1000" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7d88ea"/><stop offset="1" stop-color="#626dd5"/></linearGradient></defs>'+['M55 520L390 292C510 205 690 205 810 292L900 353C925 370 925 400 900 418L765 508C740 525 710 525 685 508L665 495C625 468 575 468 535 495L200 720C145 758 70 755 30 700C-10 645 0 565 55 520Z','M1145 704L810 932C690 1019 510 1019 390 932L300 871C275 854 275 824 300 806L435 716C460 699 490 699 515 716L535 729C575 756 625 756 665 729L1000 504C1055 466 1130 469 1170 524C1210 579 1200 659 1145 704Z'].map(d=>'<path fill="url(#'+id+')" d="'+d+'"/>').join('')+'</svg>';
}
// R16 (owner, 17 Nov): the account that is number 1 on the supporter (donation) leaderboard gets a GOLD diamond in place
// of the blue one, hover text "Top supporter". The lobby flags it on the player card (isTopSupporter, plaza/MENU-NOTE.md "top supporter";
// the badge word `top-supporter` in a badges list). Never shown with any amount. Own drawing, the supporter diamond's cut.
export const topDonor=()=>svg('Top supporter','<path d="M4.5 3h11L19 7.5 10 18 1 7.5Z" fill="#f3b33f"/><path d="M4.5 3 7 7.5H1ZM15.5 3 13 7.5H19Z" fill="#ffd76b"/><path d="M4.5 3h11L13 7.5H7Z" fill="#ffe9a3"/><path d="m10 3 3 4.5H7Z" fill="#fff8dc"/><path d="M1 7.5h6L10 18Z" fill="#d9901a"/><path d="M19 7.5h-6L10 18Z" fill="#b97510"/><path d="M7 7.5h6L10 18Z" fill="#ffc83d"/><path d="M15.6 1.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z" fill="#fff3b0"/>','supporter-badge top-supporter-badge');
const donor=()=>svg('Supporter','<path d="M4.5 3h11L19 7.5 10 18 1 7.5Z" fill="#36b6ec"/><path d="M4.5 3 7 7.5H1ZM15.5 3 13 7.5H19Z" fill="#75d6fb"/><path d="M4.5 3h11L13 7.5H7Z" fill="#b8edff"/><path d="m10 3 3 4.5H7Z" fill="#effbff"/><path d="M1 7.5h6L10 18Z" fill="#2198d4"/><path d="M19 7.5h-6L10 18Z" fill="#1185c7"/><path d="M7 7.5h6L10 18Z" fill="#59ccf7"/>','supporter-badge');
// R44 (20 Nov, owner: the RS Client badge, Discord linked + the RS Client role, should look like "a discord boost image"):
// our own drawing in that spirit, a tall pink / magenta crystal with flat facets and a light highlight (not Discord's art).
const rsClient=()=>svg('RS Client','<path d="M10 1 16.5 6v8L10 19 3.5 14V6Z" fill="#c2198c" stroke="#6e0b50" stroke-width="1" stroke-linejoin="round"/><path d="M10 1 3.5 6 10 8.5Z" fill="#ff9ae2"/><path d="M10 1 16.5 6 10 8.5Z" fill="#f25cc8"/><path d="M3.5 6 10 8.5V15L3.5 14Z" fill="#ea44bb"/><path d="M16.5 6 10 8.5V15l6.5-1Z" fill="#b5137f"/><path d="M3.5 14 10 15v4Z" fill="#a11272"/><path d="M16.5 14 10 15v4Z" fill="#7d0c5a"/><path d="M5.4 6.6 9 8v3.4L5.4 10Z" fill="#ffd6f3" opacity=".85"/>','rs-client-badge');
// R46 (owner 20 Nov: "give them a little moderator badge", not announced; then "make it green like how the discord moderator
// badge is"): our own small GREEN shield with a white star (our drawing, only the colour follows that idea),
// for every account the lobby flags (isModerator: role moderator / admin AND the ban staff; the word `moderator` in the
// presence ticket's list). It replaces the generic seal for moderators, so there is one look. The page never decides
// who is staff: only the lobby's flag draws it.
// 20 Nov (owner: "make it look professional like this", then picked option 4 of six): flat, one solid green, a crisp
// darker edge and a white inner border. Our own shape (peaked top), not Discord's badge.
export const modShield=()=>svg('Moderator','<path d="M10 1.5 16.9 3.9v5.5c0 4.3-2.9 7.3-6.9 9-4-1.7-6.9-4.7-6.9-9V3.9Z" fill="#1f9d55" stroke="#14733d" stroke-width=".9" stroke-linejoin="round"/><path d="M10 3.9 14.6 5.5v4c0 3-2 5.2-4.6 6.4-2.6-1.2-4.6-3.4-4.6-6.4v-4Z" fill="none" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>','moderator-badge');
// Season badges: ONE trophy per kind (champion, top 3, top 10) with a count like "2x", and the seasons on hover
// (owner, release 1: no row of repeated badges).
const KINDS=[['champion','Season champion',p=>p===1],['top3','Top 3 of a season',p=>p>=2&&p<=3],['top10','Top 10 of a season',p=>p>=4]];
export function groupSeasonBadges(list){
  const seen=new Set(),out=[];
  for(const a of Array.isArray(list)?list:[]){
    if(!a||typeof a!=='object')continue;
    const key=a.seasonId||a.seasonName;if(key!==undefined&&seen.has(key))continue;if(key!==undefined)seen.add(key);
    const pos=Number(a.position)||10,k=KINDS.find(x=>x[2](pos))||KINDS[2];
    let g=out.find(x=>x.kind===k[0]);if(!g){g={kind:k[0],label:k[1],seasons:[]};out.push(g);}
    g.seasons.push(String(a.seasonName||'Season'));
  }
  return KINDS.map(([k])=>out.find(g=>g.kind===k)).filter(Boolean).map(g=>({kind:g.kind,label:g.label,seasons:g.seasons,count:g.seasons.length,title:g.label+(g.seasons.length>1?', '+g.seasons.length+' times':'')+': '+g.seasons.join(', ')}));
}
export const oneTrophy=gs=>gs.length===1?gs[0]:{kind:gs[0].kind,label:gs[0].label,seasons:gs.flatMap(g=>g.seasons),count:gs.reduce((n,g)=>n+g.count,0),title:gs.map(g=>g.title).join(' · ')};   // gs: best kind first (KINDS order)
const trophyGroup=g=>'<span class="season-badge-group" title="'+escapeHTML(g.title)+'">'+svg(g.title,TROPHY,'season-top-ten season-'+g.kind)+(g.count>1?'<small class="season-count">'+g.count+'x</small>':'')+'</span>';
const TROPHY='<path d="M3 3H1v3c0 3 2 5 5 5l1-2C4 9 3 7 3 5Z" fill="#d99b12"/><path d="M17 3h2v3c0 3-2 5-5 5l-1-2c3 0 4-2 4-4Z" fill="#bb7d06"/><path d="M5 2h10v5c0 3-2 5-5 6-3-1-5-3-5-6Z" fill="#f4b928"/><path d="M5 2h5v11C7 12 5 10 5 7Z" fill="#ffe37b"/><path d="m10 5 2 2-2 3-2-3Z" fill="#39b5ed"/><path d="M9 12h2v4H9Z" fill="#c78c16"/><path d="M6 16h8v2H6Z" fill="#edb738"/>';
const pumpkinIcon=()=>'<svg class="rs-pumpkin-badge" viewBox="0 0 32 32" width="16" height="16" role="img" aria-label="Halloween pumpkin"><title>Halloween pumpkin</title><path d="M15.2 9.4c-.4-2.9.5-5.4 2.8-7 .6-.4 1.3.3.9.9-1.4 1.6-1.9 3.6-1.6 6z" fill="#4caf50"/><ellipse cx="8.6" cy="19.4" rx="7.2" ry="9.4" fill="#f57c00"/><ellipse cx="23.4" cy="19.4" rx="7.2" ry="9.4" fill="#f57c00"/><ellipse cx="12.4" cy="19.4" rx="6.6" ry="10.2" fill="#fb8c00"/><ellipse cx="19.6" cy="19.4" rx="6.6" ry="10.2" fill="#fb8c00"/><ellipse cx="16" cy="19.4" rx="4.6" ry="10.5" fill="#ff9800"/></svg>';
export function renderPlayerName(player = {}) {
  const p=player, names = new Set(Array.isArray(p.badges)?p.badges:[]);
  const known=!p.anonymous;
  const has=name=>known&&names.has(name);
  const nitro=known&&(p.isNitro===true||NITRO_IDS.has(p.id)||has('nitro'));
  const icons=[];
  const clock=Date.now()+pumpkin.skew;
  if(known&&pumpkin.ids.has(p.id)&&clock>=pumpkin.from&&clock<pumpkin.until) icons.push(pumpkinIcon());
  if(known&&(p.isTeam===true||TEAM_IDS.has(p.id)||has('team')))icons.push(team());
  if(known&&(p.isModerator===true||['moderator','admin'].includes(p.role)||has('moderator')))icons.push(modShield());   // R46: the shield (was the generic seal)
  if(known&&(p.isCreator===true||has('creator')))icons.push(check('Content creator'));
  if(known&&(p.isTopSupporter===true||has('top-supporter')))icons.push(topDonor());   // R16: number 1 supporter: the gold diamond instead of the blue one
  else if(known&&(p.isSupporter===true||has('supporter')))icons.push(donor());
  if(PASS_ON)icons.push(passBadge(p));
  if(DISCORD_ON&&known&&Array.isArray(p.discordBadges)){if(p.discordBadges.includes('booster'))icons.push(rsClient());if(p.discordBadges.includes('bug-finder'))icons.push(check('Found a bug that got fixed'));}
  // 19 Nov (owner: "why do the trophies not just show 2x instead of showing two trophies"): the three kinds are drawn with
  // the same trophy, so a champion who was also top 3 showed two identical ones. ONE trophy now, with the total as "2x";
  // the hover text still says which places in which seasons.
  if(known){const gs=groupSeasonBadges(p.seasonBadges);if(gs.length)icons.push(trophyGroup(oneTrophy(gs)));}
  return '<span class="player-name"><span class="player-label'+(nitro?' rs-nitro':'')+(PASS_ON?passNameClass(p):'')+'"'+(PASS_ON?passNameStyle(p):'')+'>'+escapeHTML(p.name||'Player')+'</span><span class="name-badges">'+icons.join('')+'</span></span>';
}

