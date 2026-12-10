# Plan : niveaux de compte, saisons, passe et prestige

Décidé le 10 décembre 2026. Rien n'est codé. Les chiffres de durée supposent un joueur régulier (~600 XP/jour).

## Ce qu'on construit

| | Niveau de compte | Niveau de saison (= passe) | 200 niveaux de saison |
|---|---|---|---|
| Remise à zéro | Jamais | Chaque saison | Chaque saison (nouvelles grilles) |
| Avance avec | L'XP | La même XP | Réussir des grilles |
| Coût | `100 + 17 × niveau²` XP (niveau 100 ≈ 2,5 ans à ~6 000 XP/jour) | 500 XP fixes par niveau, 100 niveaux (≈ 83 jours) | — |
| Donne | Le cadre de profil (tous les 10 niveaux), le prestige au niveau 100 | Le numéro et la couleur de la pastille sous l'avatar, 10 cosmétiques, des crédits / tours / tickets | De l'XP (donc du passe), un coffre par boss, un badge si les 200 sont finis |

Saisons météo : **Hiver 1er déc → 28 fév**, Printemps mars → mai, Été juin → août, Automne sept → nov.

## Décisions encore ouvertes

1. ~~Niveaux par jeu~~ : **décidé**, `game_stats.game_level` garde l'ancienne courbe (`ceil(2050 × (1 − e^(−n/20)))`) ; seul le compte passe au linéaire.
2. ~~Lancement en cours de saison~~ : **décidé**, la migration qui crée `season_progress` la remplit pour `hiver-2026` avec `sum(game_results.xp)` depuis le 1er décembre 2026 (heure de Paris) par joueur. Les gains hors puzzles (quizz, roue, avent) ne sont pas repris. Les récompenses des paliers déjà atteints sont données à la première connexion (ou dans la même migration).
3. ~~Les 10 cosmétiques de l'Hiver~~ : **validés** (voir la phase 3).
4. ~~Les récompenses entre deux cosmétiques~~ : **barème validé** (voir la phase 3).

Toutes les décisions sont prises : le plan est prêt à être codé.

---

## Phase 1 : nouvelle courbe du niveau de compte

**Fichiers :** `backend/src/utils/leveling.ts`, `src/Services/leveling.ts` (même formule des deux côtés), tests `leveling.test.ts` des deux côtés.

- Séparer la formule du compte de celle des jeux : `accountXpToNext(level) = 100 + 17 × level²`, et garder l'actuelle pour `game_level` (décidé). Aujourd'hui `addXp` sert aux deux dans `Progression.service.ts` : il prendra la fonction de coût en paramètre.
- Les autres endroits qui font monter le compte appellent aussi `addXp` : `Advent.repository.ts`, `Wheel.repository.ts`, `QuizzGames.repository.ts`, `Notifications.repository.ts`. Tous passent à la courbe du compte.
- Côté front : `xpToNextLevel` / `xpBefore` / `xpSteps` (barre du header, popup de victoire, `LevelBubble`, `PlayerProfileView`, `GameList`).
- **Migration 1.0.84 pour les joueurs existants (décidé) :** le niveau est **recalculé à partir de l'XP totale** au moment de la mise à jour (somme des anciens coûts + XP du niveau en cours), avec la nouvelle courbe. Les joueurs redescendent (ancien niveau 30 → 17, 50 → 22, 62 → 25, 100 → 30) et leur contour suit, mais personne ne perd d'XP.
- **Courbe revue le 2026-12-10 :** `100 + 108 × n` calait les 2,5 ans sur ~600 XP/jour, mais les joueurs les plus actifs gagnent ~5 500 à 6 200 XP/jour (niveau 100 de l'ancienne courbe en un mois). Passage à `100 + 17 × n²` : 2,5 ans pour eux, débuts toujours rapides pour les autres.
- Mettre à jour le commentaire en tête de `leveling.ts` (durées) et le README / CHANGELOG.

## Phase 2 : le niveau de saison

**Données :**
- `backend/src/utils/seasons.ts` (+ copie front) : la liste des saisons en code, comme `advent.ts` : `id` (`hiver-2026`), début, fin, nom, les 10 couleurs de la pastille (bleu nuit → blanc pour l'Hiver), les récompenses par palier. `currentSeason(date)`.
- Migration : table `season_progress (user_id, season_id, xp, primary key (user_id, season_id))`. Le niveau se calcule : `min(100, 1 + floor(xp / 500))`. Après 100 on peut continuer à compter l'XP (pour un classement ou un futur bonus).

**Gains :**
- Partout où le compte gagne de l'XP (les mêmes 5 endroits que la phase 1), ajouter la même XP à `season_progress` de la saison en cours, dans la même transaction. Le plus simple : une seule fonction `grantXp(trx, userId, xp)` qui fait les deux, pour ne plus répéter `addXp` + `update users` partout.
- Les réponses de victoire renvoient aussi `season: { level, xp, levelUp }` pour l'animation.

**Affichage de la pastille :**
- `Avatar.tsx` : aujourd'hui le contour (`tier-*`) et le numéro (`avatar-level`) viennent tous les deux de `level`. On sépare : `level` (compte) → contour ; nouvelle prop `season={ level, color }` → numéro et couleur de la pastille.
- Toutes les requêtes qui renvoient `user_level as level` pour afficher un avatar (24 fichiers backend, dont `Challenges`, `Daily`, `Friends`, `Leaderboard`, salons multijoueur) doivent aussi renvoyer le niveau de saison. À faire avec un fragment SQL commun (jointure sur `season_progress` de la saison en cours), comme `ACTIVE_STREAK`.
- `LevelBubble` : deux parties, « Saison Hiver · niveau 23 » (barre sur 500 XP, prochaine couleur) et « Compte · niveau 41 » (barre, prochain cadre, `TierTrack`).
- Popup de montée de niveau de saison (sur le modèle de `TierUpPopup` / `useTierUp`) quand on change de couleur.

**Fin de saison :**
- Rien à lancer : au 1er mars, `currentSeason` change et tout le monde repart à 1 tout seul (nouvelle ligne `season_progress`).
- Profil : badges des saisons passées (« Hiver 2026 · niveau 87 »), lus depuis `season_progress`.

## Phase 3 : le passe de saison (récompenses) — codée (2026-12-10)

Changements décidés en codant : palier 30 = fond animé « Givre » (au lieu d'un contour givré), palier 50 = « Dés givrés »
(dés du Yams, même si les styles de jeux sont encore réservés aux admins). Migration 1.0.86 (`rewarded_level`, `bonus_spins`).

- Dans `seasons.ts`, pour chaque palier 1 → 100 : un cosmétique tous les 10, et entre les deux des crédits, des tours de roue ou des tickets de loterie.
- Les cosmétiques sont des objets de boutique à prix 0, réservés à la saison, sur le modèle de `ADVENT_ITEMS` / `isAdventItem` dans `shop.ts` (`event: "season"`). Ils restent à vie.
- **Remise des récompenses :** ~~automatique à la montée de niveau~~ ; depuis le 2026-12-10, à récupérer d'un clic sur la carte du passe (ou « Tout récupérer »), route `POST /seasons/claim`, niveaux récupérés dans `season_progress.claimed_levels` (migration 1.0.88). Une récompense pas récupérée avant la fin de la saison est donnée d'office le lendemain, à minuit, avec une notification `season_rewards` (`services/seasonScheduler.ts`, `SeasonsRepository.settleEnded`).
- **Économie :** les crédits du passe s'ajoutent aux autres gains. Faire le total d'une saison complète et le comparer aux prix de la boutique avant de fixer le barème.
- **Page `/saison`** : la piste des 100 paliers (frise horizontale qui défile, centrée sur le palier en cours, comme `TierTrack`), le temps restant, et l'accès aux 200 niveaux. Un bouton dans le header pendant toute la saison (comme celui du calendrier de l'Avent).

**Barème revu le 10 décembre 2026 (passe façon passe de combat) :** les récompenses grossissent à chaque dizaine
(t = 0 aux niveaux 2-9, 9 aux niveaux 91-99) : crédits 15 × (t + 1) aux niveaux en 1, 2, 6, 7 ; XP du compte 40 + 20 t
en 3 et 8 ; tickets de la loterie de la semaine 1 + t/3 en 4 ; tours de roue 1 + t/4 en 5 ; coffre 40 × (t + 1) en 9 ;
l'objet en 0, + 2 000 crédits au 100. Total : ~7 500 crédits, 2 600 XP, 22 tickets, 18 tours, 10 objets. Rareté par
niveau (commune, rare, épique, légendaire, mythique) pour la couleur des cartes. Les tickets vont dans
`lottery_bonus_tickets` (source `season`) : comme ceux de la roue, ils n'ajoutent rien à la cagnotte. Le barème
ci-dessous est l'ancien.

**Ancien barème (validé puis remplacé le 10 décembre 2026) :**

| Paliers | Récompense | Total par saison |
|---|---|---|
| 80 paliers ordinaires | 25 crédits | 2 000 crédits |
| 5, 15, 25 … 95 (10 paliers) | 1 tour de roue bonus (≈ 45 crédits en moyenne + XP) | ≈ 450 crédits |
| 10, 20 … 100 (10 paliers) | Le cosmétique de la saison | — |
| 100 | 1 000 crédits en plus du cosmétique | 1 000 crédits |
| **Total** | | **≈ 3 450 crédits + 10 cosmétiques** |

- Repères : une victoire de puzzle donne 1 à 3 crédits, un tour de roue ≈ 45 en moyenne, les améliorations coûtent 300 à 5 000, les cosmétiques de boutique 15 à 50.
- Avant la mise en ligne, vérifier en prod ce qu'un joueur régulier gagne vraiment en 90 jours (`game_results.credits` + roue + loterie) : le passe ne devrait pas dépasser environ +50 % de ses gains habituels.
- Tour de roue bonus : nouvelle colonne `users.bonus_spins`, utilisée quand les tours du jour sont épuisés (`Wheel.repository.ts`).
- Pas de ticket de loterie gratuit : les tickets s'achètent en misant des crédits (`lottery.ts`), un ticket offert compliquerait le calcul de la cagnotte pour pas grand-chose.

**Les 10 cosmétiques de l'Hiver (validés le 10 décembre 2026) :** 1 type par palier pour que la piste reste variée.

| Palier | Cosmétique |
|---|---|
| 10 | Fond « Nuit d'hiver » |
| 20 | Motif flocons |
| 30 | Contour givré (par-dessus le cadre du compte, ou en option) |
| 40 | Effet de victoire « bourrasque de neige » |
| 50 | Style de grille glace (pour un jeu) |
| 60 | Fond animé « chute de neige » |
| 70 | Couleur de motif « bleu glacier » |
| 80 | Bille de Plinko boule de neige |
| 90 | Jetons de casino « cristal » |
| 100 | Fond animé « aurore boréale » |

## Phase 4 : les 200 niveaux de saison — codée (2026-12-10)

Ce qui change par rapport au plan ci-dessous :
- Pas de script ni de nouvelles grilles : les 200 niveaux sont tirés dans les banques de 1 000 niveaux déjà notées
  (comme les duels), avec une graine propre à la saison (`backend/src/utils/seasonLevels.ts`). Un niveau de saison peut
  donc être une grille déjà faite en mode Niveaux. Les banques ne changent jamais, le tirage non plus.
- Coffre du boss : gains de la grille doublés + 100 crédits.
- Carte (revue le 2026-12-10) : même décor d'hiver que le passe (`WinterBackdrop`), onglets des 10 mondes, et les 20
  niveaux du monde tous à l'écran sur un chemin qui serpente, recalculé selon la place (`winterPath.ts`).
- Niveaux dans l'ordre (décidé 2026-12-10, remplace « boss après 15 niveaux, ordre libre ») : chaque niveau s'ouvre
  après le précédent, les suivants sont cachés (le serveur ne renvoie pas leur jeu), le boss après les 19.
- Badges de saison sur le profil (GET /players/:username, `seasons`) : niveau de saison atteint pour chaque saison
  jouée, et un badge doré « 200 niveaux » quand les 200 niveaux sont réussis (calculé, pas de table).
- Header : gros bouton givré « Saison Hiver · Niveau N » juste après le logo (remplace l'icône flocon).
- Migration 1.0.87 (`season_level_progress`).

**Structure :** 10 mondes × 20 niveaux. Chaque monde = **1 niveau de chacun des 19 jeux + 1 boss**. La difficulté monte d'un monde à l'autre (monde 1 facile, monde 10 expert).

**Grilles :**
- Un script `scripts/build-season-levels.ts`, sur le modèle de `build-grid-levels.ts`, génère les 200 grilles d'une saison avec les générateurs actuels, avec une graine propre à la saison (les mêmes pour tout le monde). Sortie : `backend/src/utils/seasonLevels/hiver-2026.ts`.
- La difficulté de chaque monde s'aligne sur les réglages des mondes du mode Niveaux (monde de saison k ≈ monde 2k du mode Niveaux).
- Le boss : un jeu tiré au sort par monde, en version plus dure.

**Progression :**
- Migration : table `season_level_progress (user_id, season_id, slot, best_ms, completed_at, primary key (user_id, season_id, slot))`, sur le modèle de `puzzle_level_progress`.
- Dans un monde, les 19 niveaux sont ouverts dans n'importe quel ordre. Le boss se débloque après 15 / 19. Le monde suivant s'ouvre quand le boss est battu.
- Un jeu jamais joué par le joueur : proposer son tutoriel (mode Niveaux) avant.

**Parties :**
- Réutiliser le parcours du mode Niveaux (`Levels.routes.ts`, `levelWin.ts`, la validation par jeu dans chaque contrôleur) avec une autre source de grilles : routes `POST /saison/:slot/start` et la validation qui enregistre dans `season_level_progress`. XP et crédits à la première réussite seulement, comme `recordLevelWin`.
- Front : `/saison/niveaux` (la carte), `/saison/niveaux/:slot` (la partie). Ajouter ces routes à `routes.ts` pour le header caché et le lien de sortie de partie.

**Carte :** chemin vertical en zigzag qu'on remonte, centré sur le niveau en cours, un décor d'hiver par monde (`worlds.ts` a déjà Montagne, Banquise, Aurores et leurs flocons), l'icône du jeu sur chaque rond, le boss mis en avant. Réutiliser au maximum `LevelsMap`.

**Récompenses :** l'XP de chaque niveau (donc le passe), un coffre par boss, et un badge de profil si les 200 sont finis.

## Phase 5 : le prestige

- Ouvert au niveau de compte 100, facultatif, avec une confirmation claire.
- Migration : colonne `users.prestige smallint default 0`.
- Prestiger : `user_level` → 1, `user_xp` → 0, `prestige + 1`. On garde tout le reste.
- `LEVEL_TIERS` en version prestige : mêmes paliers, nouvelles classes CSS (`tier-prestige-*`), et un emblème avec le numéro de prestige sur l'avatar.
- Classement : tri par `prestige`, puis `user_level`, puis `user_xp` (`Leaderboard.repository.ts`).
- Pas urgent : avec la nouvelle courbe, les premiers joueurs au niveau 100 arriveront dans environ 2 ans. À coder plus tard, mais la colonne et le tri peuvent venir avec la phase 1.

## Ordre conseillé et livraison

1. Phases 1 + 2 ensemble (une même version) : nouvelle courbe, niveau de saison, nouvelle pastille. C'est le changement visible pour tout le monde.
2. Phase 3 : le passe et la page `/saison`.
3. Phase 4 : les 200 niveaux (le plus gros morceau, surtout la génération des grilles).
4. Phase 5 : le prestige, plus tard.

- Branche `feat/saisons` depuis `main`. Migrations à partir de 1.0.84 (renuméroter celles de `feat/ferme` à la reprise).
- Tests : courbes (front et back identiques), conversion de la migration, `currentSeason` aux dates limites (28 fév / 1er mars, année bissextile), gain d'XP compte + saison dans la même transaction, déblocage du boss, remise des récompenses une seule fois.
- Pour lancer l'Hiver avant fin décembre, les phases 1 à 3 suffisent. La phase 4 peut arriver en janvier en tant que « deuxième moitié » de la saison.
