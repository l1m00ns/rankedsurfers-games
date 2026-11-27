// i18n-fr.js (R55, 21 Nov 2026): the French words for i18n.js. Casual French, "tu" (a French teen player), short, because a
// phone screen is narrow. FR is an exact-match table: the key is the English text as the page draws it (spaces collapsed),
// the value the French. PATTERNS are for sentences that hold a number, a name or a time: [RegExp, "$1 ..." | function].
// Not translated, on purpose: the brand (Reverse Surfers, RS Pass, RS Cup), the modes Normal / Blitz / Custom, the names of
// items (capes, auras, hats, characters), Elo, FPS, key names, player names. Keys are checked against the page's source by
// r55/check-keys.mjs, so a typo in an English key shows up there.
// Server sentences: the lobby's own messages are NOT changed on the server; the known ones are in the "server" block below
// and anything not listed stays English.
import { PLAY } from './i18n-fr-play.js';
import { SERVER } from './i18n-fr-server.js';
import { MORE } from './i18n-fr-more.js';
export { PATTERNS } from './i18n-fr-patterns.js';
export const FR = {};
const add = (o) => Object.assign(FR, o);

// ---------------------------------------------------------------- top bar, menu, home
add({
  'online': 'en ligne',
  'Players online': 'Joueurs en ligne', 'Nobody': 'Personne', 'Duel': 'Duel',
  'Nobody is online right now.': 'Personne n’est en ligne pour le moment.',
  'Invite a friend and they will show up here.': 'Invite un ami et il apparaîtra ici.',
  'Nobody else is online right now. Invite a friend and they will show up here.': 'Personne d’autre n’est en ligne pour le moment. Invite un ami et il apparaîtra ici.',
  'Checking…': 'Vérification…', 'Checking who is online…': 'Vérification des joueurs en ligne…', 'Nobody else online · Cancel': 'Personne d’autre en ligne · Annuler',
  'Notifications': 'Notifications', 'Settings': 'Paramètres', 'Profile settings': 'Paramètres du profil', 'Main menu': 'Menu principal',
  'Practice': 'Entraînement', 'Locker': 'Casier', 'Shop': 'Boutique', 'Leaderboard': 'Classement', 'Tournaments': 'Tournois', 'Career': 'Carrière',
  'Ranks': 'Rangs', 'Friends': 'Amis', 'Support': 'Soutenir', 'Source Code (GitHub)': 'Code source (GitHub)', 'New items': 'Nouveautés', 'Friend requests': 'Demandes d\'ami',
  'Coins': 'Pièces', 'Coins 1v1': 'Pièces 1v1', 'Play Coins 1v1': 'Jouer Pièces 1v1', 'Grab every coin. First to 3.': 'Ramasse toutes les pièces. Premier à 3.',
  'Choose practice modes': 'Choisir un mode d\'entraînement', 'Practice modes': 'Modes d\'entraînement', 'Close practice modes': 'Fermer les modes d\'entraînement',
  'Unranked': 'Non classé', 'Ranked': 'Classé', 'Ranked 1v1': '1v1 classé', 'Normal or Blitz, by vote.': 'Normal ou Blitz, au vote.',
  'Play Ranked': 'Jouer en classé', 'Play Ranked 1v1': 'Jouer en 1v1 classé', 'Play Blitz 1v1': 'Jouer en 1v1 Blitz', 'Play': 'Jouer', 'Explore': 'Explorer',
  'Race one player. First to 3.': 'Affronte un joueur. Premier à 3.', 'The same race at top speed.': 'La même course à fond la caisse.',
  'Find a 2v2': 'Trouver un 2v2', 'You and a teammate against two.': 'Toi et un coéquipier contre deux.',
  'A room with a code. First to 1 to 10.': 'Un salon avec un code. Premier à 1 jusqu\'à 10.', 'Challenge a friend. Unranked.': 'Défie un ami. Sans classement.',
  'Game mode': 'Mode de jeu', 'Mode': 'Mode', 'Mode locked while finding a match': 'Mode verrouillé pendant la recherche',
  'Custom game': 'Partie perso', 'Custom game · unranked': 'Partie perso · sans classement', 'Custom game · first to 10 · Blitz': 'Partie perso · premier à 10 · Blitz',
  'Unranked 1v1': '1v1 sans classement', 'Ranked duel': 'Duel classé', 'Unranked 2v2': '2v2 sans classement',
  'Pause': 'Pause', 'Close': 'Fermer', 'Back': 'Retour', 'Cancel': 'Annuler', 'Done': 'Terminé', 'Loading': 'Chargement', 'Loading…': 'Chargement…',
  'Player': 'Joueur', 'Menu': 'Menu', 'Esc': 'Échap', 'Join our Discord': 'Rejoins notre Discord', 'Discord': 'Discord', 'Soon': 'Bientôt', 'Coming soon': 'Bientôt',
  'Placement': 'Placement', 'Top rank': 'Rang max', 'Signed out': 'Déconnecté', 'Sign in': 'Se connecter',
  'just now': 'à l\'instant', 'Nothing new': 'Rien de nouveau', 'Not yet': 'Pas encore',
});

// ---------------------------------------------------------------- sign in
add({
  'Create account': 'Créer un compte', 'Name': 'Pseudo', 'Password': 'Mot de passe',
  '3–16 letters, numbers or underscores.': '3 à 16 lettres, chiffres ou tirets bas.', 'At least 8 characters.': '8 caractères minimum.',
  'Signing in…': 'Connexion…', 'Creating…': 'Création…', 'Security check expired or failed': 'La vérification de sécurité a expiré ou a échoué',
  'Use 3–16 letters, numbers or underscores.': 'Utilise 3 à 16 lettres, chiffres ou tirets bas.', 'Enter your name.': 'Entre ton pseudo.',
  'Use at least 8 characters.': 'Utilise 8 caractères minimum.', 'Enter your password.': 'Entre ton mot de passe.', 'Please complete the check.': 'Termine la vérification.',
  'Forgot your password? Reset it with Discord': 'Mot de passe oublié ? Réinitialise-le avec Discord',
  'Source Code · GitHub': 'Code source · GitHub',
  'Local preview: Discord is not connected on this PC.': 'Aperçu local : Discord n\'est pas connecté sur ce PC.',
});

// ---------------------------------------------------------------- practice, levels
add({
  'Free run': 'Course libre', 'Four coins': 'Quatre pièces', 'Barrier clip': 'Passage de barrière', 'Three-lane coins': 'Pièces sur trois voies',
  'Practice drill': 'Exercice', 'Not run yet': 'Pas encore joué', 'Blitz speed': 'Vitesse Blitz',
  'Copy': 'Copier', 'Copied': 'Copié', 'Copy failed': 'Copie impossible',
  'Start practice': 'Lancer l\'entraînement', 'Full speed start': 'Départ à pleine vitesse', 'Restart practice': 'Relancer l\'entraînement', 'Run again': 'Rejouer', 'Resume': 'Reprendre',
  'Recent runs': 'Courses récentes', 'Recent runs · kept on this device only': 'Courses récentes · gardées sur cet appareil uniquement', 'Best': 'Record', 'New best': 'Nouveau record',
  'Frost': 'Gel', 'Aurora': 'Aurore',   // qpage: left from the removed Levels words because they also match the item names Frost and Aurora (as before)
});

// ---------------------------------------------------------------- locker, characters, items
add({
  'Character': 'Personnage', 'Cape': 'Cape', 'Aura': 'Aura', 'Trail': 'Traînée', 'Hat': 'Chapeau', 'Nothing': 'Rien',
  'No aura': 'Pas d\'aura', 'No trail': 'Pas de traînée', 'No hat': 'Pas de chapeau', 'Equipped': 'Équipé', 'Take off': 'Enlever', 'Owned': 'Possédé',
  'Wear it': 'Le porter', 'Wearing': 'Porté', 'Loading what you own…': 'Chargement de ton inventaire…', 'Not available': 'Indisponible',
});

// ---------------------------------------------------------------- shop, support, payments
add({
  'Market': 'Marché', 'Refresh': 'Actualiser', 'Ended': 'Terminé', 'Other payment methods': 'Autres moyens de paiement',
  'New drop this weekend': 'Nouveaux articles ce week-end',
  'The shop could not load. Please try again shortly.': 'La boutique n\'a pas pu se charger. Réessaie dans un moment.',
  'Waiting for payment': 'En attente du paiement', 'Opening checkout…': 'Ouverture du paiement…', 'Card · Apple Pay · Google Pay': 'Carte · Apple Pay · Google Pay',
  'Pay with Solana': 'Payer avec Solana', 'Crypto (Solana)': 'Crypto (Solana)', 'Solana': 'Solana', 'Ethereum': 'Ethereum', 'Bitcoin': 'Bitcoin',
  'Invalid checkout address.': 'Adresse de paiement invalide.', 'Invalid checkout address. Please try again.': 'Adresse de paiement invalide. Réessaie.',
  'Checkout cancelled. No payment was made.': 'Paiement annulé. Aucun paiement n\'a été fait.', 'Checkout is not open yet.': 'Le paiement n\'est pas encore ouvert.',
  'Checkout cancelled. You can try again whenever you like.': 'Paiement annulé. Tu peux réessayer quand tu veux.',
  'Getting a quote…': 'Calcul du prix…', 'Payment seen. Waiting for confirmation…': 'Paiement détecté. En attente de confirmation…',
  'Not received yet. It can take a minute after you send it.': 'Pas encore reçu. Ça peut prendre une minute après l\'envoi.',
  'Payment confirmed': 'Paiement confirmé', 'Payment confirmed.': 'Paiement confirmé.', 'Confirming your payment…': 'Confirmation de ton paiement…',
  'Payment confirmed. Your item is in your Locker.': 'Paiement confirmé. Ton objet est dans ton casier.',
  'Payment not confirmed yet. If you paid, it will appear shortly; reopen the Shop to check.': 'Paiement pas encore confirmé. Si tu as payé, il apparaîtra bientôt ; rouvre la boutique pour vérifier.',
  'Payment found · waiting for confirmations': 'Paiement trouvé · en attente de confirmations', 'Quote expired': 'Prix expiré', 'Payment needs review': 'Paiement à vérifier',
  'Waiting for verification': 'En attente de vérification',
  'Keep Reverse Surfers running.': 'Aide Reverse Surfers à continuer.', 'Choose your amount · USD': 'Choisis ton montant · USD', '$3 minimum · One-time donation': '3 $ minimum · Don unique',
  'Supporter': 'Supporter', 'Top supporter': 'Top supporter', 'Your permanent supporter badge.': 'Ton badge de supporter permanent.', 'Card & wallets': 'Carte et portefeuilles',
  'Stripe': 'Stripe', 'Apple Pay · Google Pay': 'Apple Pay · Google Pay', 'Continue with card': 'Continuer avec la carte', 'Continue with PayPal': 'Continuer avec PayPal',
  'Card payments are unavailable.': 'Les paiements par carte sont indisponibles.', 'Your name and donation total appear in Top supporters.': 'Ton pseudo et le total de tes dons apparaissent dans les Top supporters.',
  'Enter at least $3, with no more than two decimal places.': 'Entre au moins 3 $, avec deux décimales maximum.', "Stripe declined this amount. Try a smaller amount, another card, or crypto.":"Stripe a refusé ce montant. Essaie un montant plus petit, une autre carte ou la crypto.","PayPal declined this amount. Try a smaller amount, a card, or crypto.":"PayPal a refusé ce montant. Essaie un montant plus petit, une carte ou la crypto.","Card donations go up to $999,999.99. Try a smaller amount or pay with crypto.":"Les dons par carte vont jusqu’à 999 999,99 $. Essaie un montant plus petit ou paie en crypto.","PayPal donations go up to $60,000. Try a smaller amount, a card, or crypto.":"Les dons par PayPal vont jusqu’à 60 000 $. Essaie un montant plus petit, une carte ou la crypto.", 'Payment limits are unavailable. Refresh and try again.': 'Les limites de paiement sont indisponibles. Actualise la page et réessaie.',
  'Confirming your card payment…': 'Confirmation de ton paiement par carte…', 'Payment confirmed. Thank you for supporting Reverse Surfers!': 'Paiement confirmé. Merci de soutenir Reverse Surfers !',
  'This checkout has expired. Start a new checkout to continue.': 'Ce paiement a expiré. Relance un paiement pour continuer.',
  'Your payment is still processing. Your badge appears after the server confirms it.': 'Ton paiement est en cours. Ton badge apparaîtra quand le serveur l\'aura confirmé.',
  'Enter a valid amount of at least $3, with no more than two decimal places.': 'Entre un montant valide d\'au moins 3 $, avec deux décimales maximum.',
});

// ---------------------------------------------------------------- leaderboard, ranks, career, tournaments, friends
add({
  'Rank': 'Rang', 'Search players': 'Chercher un joueur', 'No player found': 'Aucun joueur trouvé', 'Find': 'Chercher', 'Find a player by name to add them': 'Cherche un joueur par son pseudo pour l\'ajouter',
  'Winner': 'Vainqueur', 'Next cup soon': 'Prochaine coupe bientôt', 'Win rate': 'Taux de victoire', 'Matches': 'Matchs', 'Best run': 'Meilleure course', 'Peak': 'Pic', 'Total distance': 'Distance totale',
  'Your replays · kept on this device': 'Tes replays · gardés sur cet appareil', 'Completed matches saved to your account': 'Matchs terminés enregistrés sur ton compte',
  'Bronze': 'Bronze', 'Silver': 'Argent', 'Gold': 'Or', 'Diamond': 'Diamant', 'Champion': 'Champion', 'Grand Champion': 'Grand Champion', 'Grand Master': 'Grand Maître', '#1 in the world': 'N°1 mondial',
  'Add a friend by name': 'Ajoute un ami par son pseudo', 'Add': 'Ajouter', 'Added': 'Ajouté', 'Accept': 'Accepter', 'Decline': 'Refuser', 'Request sent': 'Demande envoyée',
  'Wants to be friends': 'Veut devenir ton ami', 'Cancel challenge': 'Annuler le défi', 'Trade': 'Échanger', 'Friend': 'Ami', 'Friends only': 'Amis uniquement',
  'Type at least 3 letters of the name.': 'Tape au moins 3 lettres du pseudo.', 'Add a friend in Friends first': 'Ajoute d\'abord un ami dans Amis', 'Challenge a friend': 'Défier un ami',
  'Challenge': 'Défier', 'Send challenge': 'Envoyer le défi', 'Challenge sent': 'Défi envoyé', 'First to': 'Premier à', 'Fewer': 'Moins', 'More': 'Plus', 'Less': 'Moins', 'Watch': 'Regarder',
  'Report': 'Signaler', 'Reason': 'Raison', 'Send report': 'Envoyer le signalement', 'What happened?': 'Que s\'est-il passé ?', 'Other': 'Autre', 'Say in a few words what happened.': 'Explique en quelques mots ce qui s\'est passé.',
  'Report sent. Thank you.': 'Signalement envoyé. Merci.', 'Abusive chat': 'Chat abusif', 'Abusive name': 'Pseudo abusif', 'Suspected cheating': 'Triche suspectée', 'Abusive voice': 'Voix abusive',
  'Previous games': 'Matchs précédents', 'No games yet.': 'Aucun match pour l\'instant.', 'Show more': 'Voir plus', 'No replay': 'Pas de replay', 'No replay stored': 'Aucun replay gardé', 'Friendly': 'Amical',
  'Round': 'Manche', 'Rounds': 'Manches', 'playing now': 'en jeu',
});

// ---------------------------------------------------------------- profile, account
add({
  'Username': 'Pseudo', 'Save username': 'Enregistrer le pseudo', 'Saving…': 'Enregistrement…', 'Deleting…': 'Suppression…',
  'You can change it now. After a change, the next one is 30 days later.': 'Tu peux le changer maintenant. Après un changement, le suivant est possible 30 jours plus tard.',
  'Your old name': 'Ton ancien pseudo', 'Next change:': 'Prochain changement :', 'That is your username already.': 'C\'est déjà ton pseudo.',
  'Your old name is back. This did not count as a change.': 'Ton ancien pseudo est de retour. Ça ne compte pas comme un changement.', 'Username updated.': 'Pseudo mis à jour.',
  'New password': 'Nouveau mot de passe', 'Confirm new password': 'Confirme le nouveau mot de passe', 'Current password': 'Mot de passe actuel',
  'At least 8 characters. Your other devices will be signed out.': '8 caractères minimum. Tes autres appareils seront déconnectés.', 'Change password': 'Changer le mot de passe',
  'Sign out': 'Se déconnecter', 'Delete account': 'Supprimer le compte', 'Type DELETE to confirm': 'Tape DELETE pour confirmer',
  'This permanently removes your login and public profile. Competitive and moderation records are retained.': 'Ça supprime définitivement ta connexion et ton profil public. Les données de compétition et de modération sont conservées.',
  'Enter your password and type DELETE to confirm.': 'Entre ton mot de passe et tape DELETE pour confirmer.', 'The two passwords don’t match.': 'Les deux mots de passe ne correspondent pas.',
  'Use 8–128 characters for your password.': 'Utilise 8 à 128 caractères pour ton mot de passe.', 'Password changed. Your other devices were signed out.': 'Mot de passe changé. Tes autres appareils ont été déconnectés.',
  'Link Discord': 'Lier Discord',
});

// ---------------------------------------------------------------- settings
add({
  'Language': 'Langue', 'Jump': 'Sauter', 'Roll': 'Rouler', 'Left': 'Gauche', 'Right': 'Droite', 'Restart': 'Recommencer', 'Sound': 'Son', 'Radio': 'Radio', 'Full screen': 'Plein écran',
  'Show FPS': 'Afficher les FPS', 'Keystrokes': 'Touches pressées', 'Camera shake': 'Secousses de caméra',
  'Weather': 'Météo', 'Speed lines': 'Lignes de vitesse', 'Time of day': 'Heure du jour', 'Changing': 'Variable', 'Day': 'Jour', 'Night': 'Nuit',   // qpage (25 Nov)
  'Quality': 'Qualité', 'Auto': 'Auto', 'High': 'Haute', 'Low': 'Basse', 'Potato': 'Patate', 'Resolution': 'Résolution', 'FPS cap': 'Limite de FPS', 'Screen': 'Écran', 'Max': 'Max',
  'Stretched res': 'Résolution étirée', 'Toggle stretched res': 'Résolution étirée oui / non', 'How stretched': 'Niveau d\'étirement',   // R74: stretched resolution (Settings)
  'Opponent': 'Adversaire', 'Ghost': 'Fantôme', 'Marker': 'Repère', 'Off': 'Désactivé', 'Sound volume': 'Volume du son', 'Look speed': 'Vitesse de la caméra',
  'Lobby keys': 'Touches du lobby', 'Use': 'Utiliser', 'Places': 'Lieux', 'Chat': 'Chat', 'Run': 'Courir', 'Show cursor (hold)': 'Afficher le curseur (maintenir)', 'Mouse look on / off': 'Vue à la souris oui / non',
  'Emote 1': 'Emote 1', 'Emote 2': 'Emote 2', 'Emote 3': 'Emote 3', 'Emote 4': 'Emote 4', 'Fly on / off': 'Vol oui / non', 'Celebrate': 'Célébrer', 'Push to talk': 'Appuyer pour parler',
  'Walking': 'Marche', 'the same keys as in a run (Keys, above)': 'les mêmes touches que pendant une course (Touches, au-dessus)', 'Reset to default': 'Réinitialiser',
  'Voice chat': 'Chat vocal', 'Voice': 'Voix', 'Open mic': 'Micro ouvert', 'Own': 'Perso', 'Your own FPS cap': 'Ta propre limite de FPS',
  'Turn sound on': 'Activer le son', 'Sound is off': 'Le son est coupé', 'Turn game sound on': 'Activer le son du jeu',
  'Your browser is drawing the game without the graphics card. Turn on hardware acceleration in the browser settings for a smooth game.': 'Ton navigateur affiche le jeu sans carte graphique. Active l\'accélération matérielle dans les réglages du navigateur pour un jeu fluide.',
  'Space': 'Espace', 'Enter': 'Entrée', 'Tab': 'Tab', 'Delete': 'Suppr', 'Caps': 'Verr. maj', 'Shift': 'Maj', 'R Shift': 'Maj D', 'Ctrl': 'Ctrl', 'R Ctrl': 'Ctrl D', 'Alt': 'Alt', 'R Alt': 'Alt D', 'Wheel ↑': 'Molette ↑', 'Wheel ↓': 'Molette ↓',
});

// ---------------------------------------------------------------- notifications
add({
  'wants to be friends': 'veut devenir ton ami', 'challenged you': 't\'a défié', 'sent you a trade offer': 't\'a envoyé une offre d\'échange', 'answered your trade offer': 'a répondu à ton offre d\'échange',
  'Your rating was corrected': 'Ton classement a été corrigé', 'Season reward': 'Récompense de saison', 'Account notice': 'Avis sur ton compte', 'View': 'Voir',
});

add(PLAY); add(MORE); add(SERVER);   // the match, lobby and replay screens; the lobby's own sentences (checked against base/lobby.mjs)
