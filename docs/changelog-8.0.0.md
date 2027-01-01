# Brouillon du changelog de la 8.0.0

Le multijoueur n'est pas encore sorti. Le jour de la sortie : copier cette section en haut de `CHANGELOG.md`, mettre la
date, passer les deux `package.json` à `8.0.0` et supprimer ce fichier.

## 8.0.0 — (date de sortie)

Nouvel onglet : le Multijoueur ! Huit jeux à jouer en direct avec tes ami·e·s, d'un simple lien et sans compte.

### Multijoueur
- Huit jeux : Morpion, Morpion ultime, Quatre en ligne, Billard et Foot de palets à 2, Yams et Poker jusqu'à 6, et Chromo, un jeu de cartes, jusqu'à 8
- Crée un salon, envoie le lien ou le code, choisis le jeu et lance la partie
- Pas besoin de compte pour jouer : un pseudo suffit
- Il manque du monde ? Ajoute des robots, du Débutant à l'Expert
- Trop de monde ? Les autres regardent la partie, et le chef du salon peut les faire jouer ensuite
- Les règles de chaque jeu sont expliquées sur place, même en pleine partie

### Foot de palets
- Six palets chacun, un ballon, deux buts : tire un palet en arrière, vise avec la flèche et lâche
- Passe le ballon à un autre de tes palets : il s'y colle, le palet se replace derrière lui, et tu rejoues
- Deux passes d'affilée au plus, réglable de 1 à 5 ou sans limite
- Choisis tes formations avant le match, une pour attaquer et une pour défendre, sans que l'autre les voie
- Matchs en 1, 2, 3 ou 5 buts, avec 15, 25 ou 45 secondes par tir, ou sans limite

### Poker
- Deux façons de jouer : fermé à 5 cartes, à l'ancienne, ou Texas Hold'em
- Mise tes crédits : chacun pose la même cave, de 100 à 1000 crédits, et repart avec les jetons qu'il lui reste
- Tu ne peux pas perdre plus que ta cave, et tu quittes la table quand tu veux
- Pour miser des crédits, il faut un compte d'au moins 7 jours
- Ou joue avec de faux jetons : personne ne dépense ni ne gagne rien, et les robots et les amis sans compte peuvent jouer

### Miser des crédits
- Dans les sept autres jeux aussi, le chef du salon peut fixer une mise, de 50 à 1000 crédits, la même pour tous
- Le gagnant prend tout le pot, et les ex æquo se le partagent
- Quitter en pleine partie, c'est perdre sa mise

### Quizz
- Salons : joue un match en 2, 3 ou 5 victoires, les parties s'enchaînent toutes seules
- L'admin du salon peut fixer une mise, de 50 à 200 crédits : le gagnant prend tout, les ex æquo partagent
- Pour miser, il faut un compte d'au moins 7 jours, et quitter le salon en pleine partie fait perdre sa mise

### Variantes et réglages
- Morpion : Éphémère (tes plus anciens signes s'effacent), À l'envers, et des grilles jusqu'à 9 × 9
- Morpion ultime : Conquête, où le plus de petites grilles gagnées l'emporte
- Quatre en ligne : Éjection, À l'envers, Récolte, et des grilles plus grandes
- Yams : Descendante, Montante, ou Éclair en 6 cases
- Chromo : Course aux points, ou Élimination à 20 cartes en main
- Billard : jeu de la 8, jeu de la 9 ou À la suite, avec la 8 par les bandes ou en poche annoncée si tu veux corser
- Des préréglages tout prêts, comme les « Règles du bar » au billard
- Aux jeux à 2, des matchs en 2, 3 ou 5 victoires

### Boutique
- Les prix changent : les objets les plus beaux deviennent des pièces rares, à gagner sur la durée
- Tout ce que tu as déjà acheté reste à toi
- Les grilles rapportent trois fois plus de crédits : 3, 6 ou 9 selon la difficulté, le double pour le défi du jour
- Morpion : des signes de glace et de feu, valables aussi au Morpion ultime
- Quatre en ligne : des jetons de glace, de feu, en pièces d'or et de cuivre, en biscuits ou en pierres précieuses
- Chacun a ses animations et ses sons, et ton adversaire les voit et les entend aussi

### Sur téléphone
- La page de la saison est refaite : une page de récompenses tient presque sur un écran, et tu passes à la suivante en glissant le doigt
- La fenêtre de victoire est bien plus courte : tous les boutons restent visibles, même sur un petit téléphone
- Tu peux enfin vider ta grille d'un bouton, merci à @Alex_Nalu d'avoir remarqué son absence. (il était dispo sur pc, mais pas mobile)
- Invité dans un salon sans avoir l'appli ? La page d'installation t'affiche le code à entrer une fois JokR installé

### Et aussi
- Échelle : les lettres pas encore tapées sont bien plus pâles, on les distingue d'un coup d'œil de celles que tu viens d'entrer — merci à @Eau_rayée pour l'idée
- Fenêtre de victoire : une jauge montre ton niveau global, en plus de ton niveau de saison
- Nouvelle page « Crédits et sources », en bas du site : les sons, photos, icônes et données faits par d'autres, avec leurs auteurs

### Corrections
- Classements : changer vite d'onglet n'affiche plus les joueurs de l'ancien onglet
- Les Dés givrés gagnés dans le passe Hiver peuvent être choisis dans Personnaliser
