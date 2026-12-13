# Numéros de version

Une version de JokR s'écrit `MAJEURE.MINEURE.CORRECTIF`, par exemple `6.1.0`. Ces règles sont tirées des versions
publiées dans [`CHANGELOG.md`](../CHANGELOG.md).

## Choisir le numéro

Pars de la dernière version de `CHANGELOG.md` et lis tous les commits depuis son commit `chore: version X`
(`git log <commit>..HEAD`). C'est le plus gros changement de la liste qui décide du numéro.

### Majeure : `6.1.0` → `7.0.0`

Un nouveau pilier du site, qui change la façon dont on y joue :
- un nouvel onglet principal (2.0.0 Hasard, 5.0.0 Quizz) ;
- un nouveau support (4.0.0 l'appli sur téléphone) ;
- un système qui touche tout le site (6.0.0 les saisons, avec le niveau de compte recalculé) ;
- une refonte d'ensemble d'un pilier existant, nouveaux jeux et header neuf compris (3.0.0 Hasard).

Un changement qui touche les comptes de tout le monde (progression recalculée, données migrées) est aussi majeur.

### Mineure : `6.0.1` → `6.1.0`

Une vraie fonctionnalité dans ce qui existe déjà :
- un ou plusieurs nouveaux jeux (3.1.0 Tracé, 4.1.0 onze jeux) ;
- un nouveau mode ou un nouveau système (3.1.0 mode Niveaux, 3.2.0 succès et boutique, 4.2.0 onglet Social) ;
- un événement (5.1.0 calendrier de l'avent) ;
- une refonte d'une partie existante (nouvelle interface, nouveaux modes de jeu du Quizz, etc.) ;
- de nouveaux contenus en quantité (thèmes du Quizz, objets de la boutique, niveaux), dès qu'ils sont annoncés aux joueurs.

### Correctif : `6.1.0` → `6.1.1`

Rien de nouveau à découvrir :
- des corrections de bugs (5.0.1, 4.2.2, 3.1.2) ;
- des retouches d'affichage, sur téléphone ou ailleurs ;
- un petit ajout qui ne change pas la façon de jouer (6.0.1 aperçus des liens partagés et page itch.io, 4.2.1 pub
  récompensée).

### En cas de doute

- On prend le plus gros changement : une seule fonctionnalité au milieu de dix corrections, c'est une mineure.
- Entre mineure et majeure, la question à se poser : l'accroche du changelog annonce-t-elle « un nouveau JokR »
  (nouvel onglet, nouveau support, système qui touche tous les comptes) ? Si oui, majeure. Sinon, mineure.
- Une majeure remet la mineure et le correctif à 0 (`7.0.0`), une mineure remet le correctif à 0 (`6.2.0`).
- Le numéro ne revient jamais en arrière et on ne saute pas de numéro.

## Faire la release

1. **Choisir le numéro** avec les règles ci-dessus.
2. **Écrire la section** en haut de `CHANGELOG.md` (page « Nouveautés » du site et popup des nouveautés) :
   - le titre : `## X.Y.Z — 13 décembre 2026` (date en toutes lettres, « 1er » pour le premier du mois) ;
   - une phrase d'accroche qui tutoie le joueur ;
   - des rubriques `###` par partie du site (Quizz, Hasard, Sur téléphone…), puis `### Et aussi`, puis
     `### Corrections` ;
   - le point de vue du joueur, sans détail technique (ni migration, ni route, ni nom de fichier) ;
   - un joueur qui a donné une idée ou signalé un bug est remercié par `@pseudo`, qui devient un lien vers son
     profil.
3. **Mettre le même numéro** dans le champ `version` de `package.json` et de `backend/package.json`.
4. **Commiter** sur `main` : `chore: version X.Y.Z`, avec seulement ces trois fichiers.
5. **Pousser** `main` (seulement quand l'utilisateur le demande). Le déploiement (`pnpm deploy:nas`) est une étape à
   part, faite à la demande.
