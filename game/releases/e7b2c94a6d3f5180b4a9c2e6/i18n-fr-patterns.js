// i18n-fr-patterns.js (R55): French for sentences with a number, a name, a date or a time in them. Each entry is
// [RegExp on the whole text (outer spaces removed), "text with $1 $2" | (match, tr) => text]. Names are copied as they are.
const MONTHS = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.',
  January: 'janvier', February: 'février', March: 'mars', April: 'avril', June: 'juin', July: 'juillet', August: 'août', September: 'septembre', October: 'octobre', November: 'novembre', December: 'décembre' };
const MON = Object.keys(MONTHS).join('|');
const DAYS = { Monday: 'lundi', Tuesday: 'mardi', Wednesday: 'mercredi', Thursday: 'jeudi', Friday: 'vendredi', Saturday: 'samedi', Sunday: 'dimanche' };
const span = (s) => s.replace(/(\d+)\s*d\b/g, '$1 j').replace(/(\d+)\s*h\b/g, '$1 h').replace(/(\d+)\s*m\b/g, '$1 min').replace(/(\d+)\s*s\b/g, '$1 s');   // 2d 23h -> 2 j 23 h
const date = (s) => s.replace(new RegExp('\\b(' + MON + ')\\b', 'g'), (m) => MONTHS[m]).replace(new RegExp('\\b(' + Object.keys(DAYS).join('|') + ')\\b', 'g'), (m) => DAYS[m]);
export const PATTERNS = [
  [/^Waiting for opponent (\d+:\d{2})$/, "En attente de l’adversaire $1"],
  // time and dates
  [/^(\d+) min ago$/, 'il y a $1 min'], [/^(\d+) h ago$/, 'il y a $1 h'], [/^(\d+) d ago$/, 'il y a $1 j'],
  [/^Ends in (.+)$/, (m) => 'Fin dans ' + span(m[1])], [/^Ends in \.\.\.$/, 'Fin dans ...'],
  [new RegExp('^(\\d{1,2}) (' + MON + ') (\\d{4})$'), (m) => m[1] + ' ' + MONTHS[m[2]] + ' ' + m[3]],
  [new RegExp('^(' + MON + ') (\\d{1,2}),? (\\d{4})$'), (m) => m[2] + ' ' + MONTHS[m[1]] + ' ' + m[3]],
  [new RegExp('^(' + MON + ') (\\d{1,2})$'), (m) => m[2] + ' ' + MONTHS[m[1]]],
  [new RegExp('^(\\d{1,2}) (' + MON + ')$'), (m) => m[1] + ' ' + MONTHS[m[2]]],
  // home
  [/^Season (\d+)$/, 'Saison $1'], [/^Placement (\d+) of (\d+)$/, 'Placement $1 sur $2'], [/^([\d,]+) Elo to (.+)$/, (m, t) => m[1] + ' Elo avant ' + t(m[2])],
  [/^Profile settings for (.+)$/, 'Paramètres du profil de $1'], [/^Searching (\d+:\d\d)$/, 'Recherche $1'], [/^Remove (.+)$/, 'Retirer $1'],
  [/^No ranked players yet\. Play (\d+) matches to be listed\.$/, 'Aucun joueur classé pour l\'instant. Joue $1 matchs pour apparaître.'],
  [/^First (\d+) matches$/, '$1 premiers matchs'], [/^(\d+) matches$/, '$1 matchs'], [/^Best ([\d,]+) m$/, 'Record $1 m'],
  [/^Owned ×(\d+)$/, 'Possédé ×$1'], [/^Owned$/, 'Possédé'], [/^another for (.+)$/, 'un autre pour $1'],
  [/^(.+) (trail)$/, (m) => 'Traînée ' + m[1]], [/^(.+) aura$/, 'Aura $1'], [/^\.\.\. aura$/, 'Aura ...'],
  // match
  // ticket 0139: the waiting pill. "to finish" first: the shorter rule below matched it and left "to finish" in English
  [/^Waiting for (.+) to finish…$/, 'En attente de $1…'], [/^room recorded (\d+) m$/, 'le serveur a enregistré $1 m'],
  [/^Waiting for (.+)…$/, 'En attente de $1…'], [/^Accept in (\d+)s$/, 'Accepte dans $1 s'], [/^Accept in$/, 'Accepte dans'],
  [/^Round (\d+) starts in$/, 'La manche $1 commence dans'], [/^Round (\d+) won$/, 'Manche $1 gagnée'], [/^Round (\d+) lost$/, 'Manche $1 perdue'], [/^Round (\d+)$/, 'Manche $1'],
  [/^Round (\d+) vs (.+)$/, 'Manche $1 contre $2'], [/^first to (\d+)$/, 'premier à $1'], [/^First to (\d+)$/, 'Premier à $1'], [/^Custom game · first to (\d+)( · Blitz)?$/, (m) => 'Partie perso · premier à ' + m[1] + (m[2] || '')],
  [/^Waiting for (.+) to finish…$/, 'En attente de $1…'], [/^(.+) left the match$/, '$1 a quitté le match'], [/^([+−-]?\d+) Elo$/, '$1 Elo'],
  [/^Ban (.+)\?$/, 'Bannir $1 ?'], [/^Wait (\d+) ?s before another invite\.$/, 'Attends $1 s avant une autre invitation.'], [/^Wait (\d+)s$/, 'Attends $1 s'],
  [/^(.+) wants a 1v1 \(first to (\d+)\)$/, '$1 veut un 1v1 (premier à $2)'], [/^Invite sent to (.+)\. Waiting 30 s\.\.\.$/, 'Invitation envoyée à $1. Attente de 30 s...'],
  [/^No answer from (.+)\. The room is closed\.$/, 'Pas de réponse de $1. Le salon est fermé.'], [/^1v1 sent to (.+)\. It starts when they accept\.$/, '1v1 envoyé à $1. Il commence quand ton ami accepte.'],
  [/^Going to (.+)$/, 'Direction $1'], [/^You found all (\d+)(.*)$/, (m, t) => 'Tu as tout trouvé (' + m[1] + ')' + m[2]], [/^Sky climb: (.+)$/, 'Escalade du ciel : $1'],
  [/^(.+) is full\. You are in (.+)$/, '$1 est plein. Tu es dans $2'], [/^Waiting for (.+) to answer$/, 'En attente de la réponse de $1'],
  // R56 (21 Nov): the real ranked pause (play.js): the pause budget, the warning, the run the 15 s rule ended
  [/^(\d+) s of pause left$/, 'Encore $1 s de pause'], [/^LOSING IN (\d+)$/, 'PERDU DANS $1'], [/^your run ended at (.+) m$/, "ta course s'arrête à $1 m"],
  [/^Out of pause time: your run ended at (.+) m$/, "Plus de temps de pause : ta course s'arrête à $1 m"], [/^Out of pause time: your last run ended at (.+) m$/, "Plus de temps de pause : ta dernière course s'arrête à $1 m"],
  // notifications
  [/^challenged you to a (Normal|Blitz) match$/, 't\'a défié pour un match $1'], [/^pending$/, 'en attente'], [/^accepted$/, 'accepté'], [/^declined$/, 'refusé'], [/^cancelled$/, 'annulé'], [/^expired$/, 'expiré'],
  // trades
  [/^Trade with (.+)$/, 'Échange avec $1'], [/^To (.+)$/, 'À $1'], [/^From (.+)$/, 'De $1'], [/^Trade (open|accepted|declined|cancelled|expired|failed|done)$/, (m, t) => 'Échange ' + t(m[1])],
  [/^open$/, 'ouvert'], [/^failed$/, 'échoué'], [/^done$/, 'terminé'],
  // pass
  [/^Step (\d+)$/, 'Étape $1'], [/^of (\d+)$/, 'sur $1'], [/^([\d,]+) XP to step (\d+)$/, '$1 XP avant l\'étape $2'], [/^(.+) rewards$/, 'Récompenses : $1'],
  [/^Paid (\d+) months ahead: the most you can\.$/, 'Payé $1 mois d\'avance : le maximum.'], [/^Active until (.+)$/, (m) => 'Actif jusqu\'au ' + date(m[1])], [/^renews$/, 'se renouvelle'], [/^runs out$/, 'se termine'],
  [/^RS Pass · (.+) a month$/, 'RS Pass · $1 par mois'], [/^Your look$/, 'Ton look'], [/^other players see it$/, 'les autres joueurs le voient'], [/^shows while the RS Pass is active$/, 's\'affiche tant que le RS Pass est actif'],
  [/^One month with (.+)$/, 'Un mois avec $1'], [/^ends (.+)$/, (m) => 'fin le ' + date(m[1])],
  // paid unban
  [/^Unban this account — (.+)$/, 'Débannir ce compte — $1'], [/^Paying (.+) lifts this ban once, right after the payment is confirmed\.$/, 'Payer $1 lève ce ban une fois, juste après la confirmation du paiement.'],
  [/^for (.+)\. Choose how to pay:$/, 'pour $1. Choisis comment payer :'], [/^This account was banned by (.+?)( on (.+))?\.$/, (m) => 'Ce compte a été banni par ' + m[1] + (m[3] ? ' le ' + date(m[3]) : '') + '.'],
  [/^Send exactly$/, 'Envoie exactement'], [/^(.+) SOL$/, '$1 SOL'],
  // profile
  [/^Until (.+) you can only take your old name back\.$/, (m) => 'Jusqu\'au ' + date(m[1]) + ' tu ne peux que reprendre ton ancien pseudo.'], [/^You can change your username again on (.+)$/, (m) => 'Tu pourras changer de pseudo le ' + date(m[1])],
  [/^is kept for you until (.+)\.$/, (m) => 'est gardé pour toi jusqu\'au ' + date(m[1]) + '.'], [/^(.+) is already banned\.$/, '$1 est déjà banni.'],
  // misc
  [/^Loading (\d+)%$/, 'Chargement $1 %'], [/^(.+) joined$/, '$1 a rejoint'], [/^Playing (.+)$/, 'En jeu contre $1'], [/^Run saved · Waiting for \.\.\.$/, 'Course enregistrée · En attente de ...'],
  [/^· (new best|best)$/, (m) => '· ' + (m[1] === 'best' ? 'record' : 'nouveau record')], [/^· that is all of them$/, "· c'est tout"],
  [/^(\d+) fps$/, '$1 fps'], [/^less than (\d+) fps$/, 'moins de $1 fps'],
  [/^Hold (.+) to talk ·?$/, 'Maintiens $1 pour parler'], [/^Push to talk \((.+)\)$/, 'Appuyer pour parler ($1)'], [/^Lobby voice: on · (\d+) in range$/, 'Voix du lobby : activée · $1 à portée'],
];
