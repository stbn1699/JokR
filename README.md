# JokR

Plateforme de mini-jeux avec comptes joueurs et progression (niveaux et XP, globaux et par jeu).
Jeux disponibles :

- **Sudoku** : grille 9×9, de 20 à 55 cases à remplir.
- **Binero** (Takuzu) : grille de 0 et de 1, en 6×6, 8×8, 10×10 ou 12×12. Jamais trois chiffres identiques
  côte à côte, autant de 0 que de 1 par ligne et par colonne, pas deux lignes (ou colonnes) identiques.
- **Rikudo** : plateau en nid d'abeille de 36, 60 ou 90 cases autour d'une case centrale vide. Placer les nombres
  de 1 à N pour que deux nombres consécutifs soient voisins ; un point entre deux cases impose que leurs nombres
  se suivent. 1 et N sont toujours donnés.
- **Tectonic** (Suguru) : grille de 5×5 à 8×8 découpée en zones de 1 à 5 cases. Une zone de n cases contient
  les nombres de 1 à n, et deux cases qui se touchent (diagonales comprises) n'ont jamais le même nombre.
- **Galaxies** (Tentai Show) : grille de 5×5 à 10×10 avec des points. Tracer des murs entre les cases pour la
  découper en galaxies : chacune contient un seul point et reste identique après un demi-tour autour de lui.
  Le réglage avant la partie est le nombre de murs déjà tracés en aide ; une galaxie terminée se colore.
- **Shikaku** (Rectangles) : grille de 5×5 à 15×15 avec des nombres. La découper en rectangles qui contiennent
  chacun un seul nombre, égal à leur aire. On trace un rectangle en glissant d'une case à l'autre ; le réglage
  avant la partie est le nombre de rectangles déjà tracés en aide.
- **Queens** : grille de 6×6 à 10×10 découpée en autant de zones de couleur. Placer une dame par ligne, par colonne
  et par zone, sans que deux dames se touchent (diagonales comprises). Un appui met une croix, un deuxième une dame ;
  glisser met des croix. Le réglage avant la partie est le nombre de dames déjà placées en aide.

Avant chaque partie, une popup permet de choisir les paramètres (taille, nombre de cases à remplir)
et affiche l'XP gagnée à la résolution.

En jeu :

- **Chrono** pendant la partie ; le temps officiel est mesuré par le serveur. Badge « Nouveau record »
  quand c'est le meilleur temps du joueur sur la même configuration.
- **Annuler / Rétablir** (boutons ou Ctrl+Z / Ctrl+Y).
- **Montrer les erreurs** (option) : les cases qui contredisent déjà les règles passent en rouge.
- **Notes au crayon** au Sudoku (bouton ✏ ou touche N).
- **Reprise** d'une partie plus tard : le temps passé sur la grille est compté et gardé par le serveur (en pause quand on quitte la page), et un défi ou un niveau commencé garde son temps sur tous les appareils du joueur.
- Jouable à la souris et au doigt (panneau des chiffres), mise en page adaptée aux téléphones.

Autour des jeux :

- **Défi du jour** : une grille Sudoku (9×9, 45 cases), une Binero (10×10, 50 cases), un Rikudo (60 cases,
  40 à remplir) un Tectonic (7×7, 34 cases), une Galaxies (7×7, sans aide), un Shikaku (10×10, sans aide) et un Queens (8×8, sans aide) par jour, les mêmes pour tout le monde, avec un classement au temps. Une seule réussite comptée
  par jour (XP et classement), avec XP et crédits doublés. Le jour change à minuit, heure de Paris : le serveur génère alors les grilles du
  nouveau jour (et au démarrage si elles manquent), et les pages ouvertes se mettent à jour d'elles-mêmes
  quelques secondes après minuit. Tous les défis (mois par mois, jour par jour) sont sur `/defi` ; ceux des jours passés se rejouent :
  ils comptent alors comme une partie normale (XP habituelle) et n'entrent pas dans le classement de leur jour.
- **Classements** : XP globale, niveau par jeu, et défi du jour (page `/classements`).
- **Profil** : stats par jeu, historique des parties, changement de mot de passe, suppression du compte.

## Version et nouveautés

La version du site est le champ `version` de `package.json`. Elle s'affiche en bas à droite
du site, avec un lien vers la page « Nouveautés » (`/nouveautes`), qui affiche [`CHANGELOG.md`](CHANGELOG.md).
Pour une nouvelle version : ajouter une section en haut de `CHANGELOG.md` et mettre le même numéro dans
`package.json` (un test vérifie que les deux correspondent).
Règles pour choisir le numéro (majeure, mineure, correctif) et étapes de la release : [`docs/versions.md`](docs/versions.md).

## Stack

| Partie   | Techno                                              | Dossier      |
|----------|-----------------------------------------------------|--------------|
| Front    | React 19, Vite, TypeScript, Sass, React Router      | `src/`       |
| API      | Node, Express 5, TypeScript, Kysely, JWT, bcrypt    | `backend/`   |
| Base     | PostgreSQL, migrations Flyway                       | `database/`  |

## Prérequis

- Node 20 ou plus
- [pnpm](https://pnpm.io/installation) 10 : le front et l'API forment un workspace pnpm, avec un seul lockfile
- PostgreSQL
- [Flyway CLI](https://documentation.red-gate.com/fd/command-line-184127404.html) pour les migrations

## Installation

À la racine, une seule commande installe les dépendances du front et de l'API :

```bash
pnpm install
```

### 1. Base de données

Créer une base `jokr`, puis appliquer les migrations. Le mot de passe Postgres se passe par variable d'environnement
(il ne doit pas être écrit dans `database/flyway.conf`, qui est versionné) :

```bash
FLYWAY_PASSWORD=<mot de passe postgres> pnpm migrate
```

### 2. API

```bash
cd backend
cp .env.example .env   # puis remplir les valeurs (voir le fichier)
pnpm dev               # http://localhost:3000
```

Le serveur refuse de démarrer si `JWT_SECRET` manque ou fait moins de 32 caractères.
La commande pour en générer un est dans `backend/.env.example`.

### 3. Front

```bash
cp .env.example .env   # VITE_API_URL=http://localhost:3000
pnpm dev               # http://localhost:5173
```

## Scripts

| Où         | Commande         | Effet                                   |
|------------|------------------|-----------------------------------------|
| racine     | `pnpm dev`       | front en mode dev                       |
| racine     | `pnpm build`     | typecheck + build du front dans `dist/` |
| racine     | `pnpm lint`      | ESLint sur tout le projet               |
| racine     | `pnpm test`      | tests du front (Vitest)                 |
| racine     | `pnpm test:all`  | tests du front et de l'API              |
| racine     | `pnpm migrate`   | migrations Flyway                       |
| racine     | `pnpm docker:image` | image Docker exportée dans `jokr-<version>.tar` |
| racine     | `pnpm deploy:nas` | construit l'image et met à jour le NAS par SSH |
| racine     | `pnpm deploy:vps` | construit l'image sur le VPS (dernier commit) et met jokr.in à jour |
| `backend/` | `pnpm dev`       | API avec rechargement automatique       |
| `backend/` | `pnpm typecheck` | vérification des types de l'API         |
| `backend/` | `pnpm test`      | tests de l'API (Vitest)                 |
| `backend/` | `pnpm build`     | compile l'API dans `backend/dist/`      |
| `backend/` | `pnpm start`     | lance l'API compilée                    |

La CI GitHub Actions (`.github/workflows/ci.yml`) lance lint, typecheck, tests et builds à chaque push sur `main`
et sur chaque pull request.

## Déploiement (Docker sur un NAS Synology)

L'image `jokr` contient le front compilé et l'API : un seul conteneur, un seul port, l'API sous `/api`.
Au démarrage, elle applique d'elle-même les migrations manquantes de `database/migrations`
(compatible Flyway : même table `flyway_schema_history`, mêmes checksums), puis lance le site.
Le dossier [`deploy/`](deploy) contient le projet à installer sur le NAS : l'application et sa base Postgres.

### Construire l'image (sur le PC)

Docker Desktop doit être lancé.

```bash
pnpm docker:image
```

Cela produit `jokr-<version>.tar` (~135 Mo, ex : `jokr-3.1.1.tar`) à la racine du projet, avec la version de
`package.json`. L'image y porte deux tags : `jokr:<version>`, pour voir dans Container Manager quelle version
tourne, et `jokr:latest`, celui qu'utilise le `docker-compose.yml`. L'image est construite pour les NAS Intel/AMD
(`linux/amd64`, la grande majorité des Synology). Pour un modèle ARM, remplacer par `linux/arm64` dans `scripts/docker-image.mjs`.

### Première installation

1. **Dossier** : dans File Station, créer un dossier (ex : `docker/jokr`) et y déposer
   `deploy/docker-compose.yml` ainsi qu'un fichier `.env` copié depuis `deploy/.env.example`
   et rempli (mot de passe Postgres, `JWT_SECRET`, port).
2. **Image** : Container Manager → Image → Ajouter → Ajouter à partir d'un fichier → `jokr-<version>.tar`.
3. **Projet** : Container Manager → Projet → Créer, nom `jokr`, chemin = le dossier de l'étape 1,
   source « Utiliser le docker-compose.yml existant ». Valider : la base et le site démarrent.
   Le site répond sur `http://ip-du-nas:8080`.
4. **HTTPS (recommandé)** : Panneau de configuration → Portail de connexion → Avancé → Proxy inversé.
   Source `https://jokr.ton-domaine:443`, destination `http://localhost:8080`.
   Garder `TRUST_PROXY=1` dans `.env` dans ce cas (sinon `0`).

Les données de la base sont dans le sous-dossier `data/postgres` du projet.

### Mettre à jour depuis le PC (`pnpm deploy:nas`)

Une seule commande, Docker Desktop lancé :

```bash
pnpm deploy:nas
```

Elle construit l'image, l'envoie compressée dans le Docker du NAS par SSH (sans fichier `.tar`), puis demande de
confirmer que le site est fermé (étape 3 ci-dessous). Elle recrée alors seulement le conteneur du site : la base
continue de tourner, les migrations s'appliquent au démarrage. Elle attend que le site réponde (`/api/ping`), affiche
les logs s'il ne démarre pas, puis supprime les anciennes images en gardant la version précédente.

- `--yes` : sans confirmation
- `--skip-build` : renvoie l'image déjà construite
- `--rollback 4.0.1` : remet une version encore présente sur le NAS

Le conteneur reste dans le projet compose `jokr` : Container Manager et Portainer le voient comme avant.

**À faire une fois :**

1. **SSH** : DSM → Panneau de configuration → Terminal et SNMP → « Activer le service SSH ». Le service
   « Accueil de l'utilisateur » doit aussi être activé (Panneau de configuration → Utilisateur → Avancé).
2. **Clé SSH**, depuis PowerShell sur le PC (avec un utilisateur DSM administrateur, mot de passe demandé une
   dernière fois) :

   ```powershell
   type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh utilisateur@ip-du-nas "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && chmod 755 ~"
   ```

   Le `chmod 755 ~` compte : SSH ignore la clé si le dossier personnel est accessible en écriture aux autres,
   ce qui est le cas par défaut sur Synology. Vérifier ensuite que `ssh utilisateur@ip-du-nas` ne demande plus
   de mot de passe.
3. **Docker sans mot de passe** : sur Synology, Docker demande `sudo`. Le script n'utilise que `docker` et
   `docker-compose`, à autoriser sans mot de passe :

   ```bash
   ssh -t utilisateur@ip-du-nas
   which docker            # normalement /usr/local/bin/docker
   echo "utilisateur ALL=(root) NOPASSWD: /usr/local/bin/docker, /usr/local/bin/docker-compose" | sudo tee /etc/sudoers.d/jokr-deploy
   sudo chmod 440 /etc/sudoers.d/jokr-deploy
   sudo -n docker ps       # doit lister les conteneurs sans demander de mot de passe
   ```

4. **Réglages** : copier `deploy/nas.example.json` en `deploy/nas.json` (ignoré par git) et remplir `host`
   (`utilisateur@ip-du-nas`) et `dir`, le dossier du projet sur le NAS. Ce dossier est indiqué dans Portainer,
   dans les *Labels* du conteneur du site : `com.docker.compose.project.working_dir`.

### Mettre à jour à la main

1. Sur le PC : `pnpm docker:image`.
2. Container Manager → Image → Ajouter → Ajouter à partir d'un fichier → le nouveau `jokr-<version>.tar`
   (il remplace `jokr:latest` ; l'image apparaît aussi sous `jokr:<version>`).
3. Sur le site, en administrateur : Statistiques → onglet **En direct**. Regarder qui est où (puzzles, roulette,
   Plinko, reste du site), puis « Fermer le site pour la mise à jour ». Le serveur refuse toute nouvelle partie et
   chaque joueur passe sur l'écran « Mise à jour en cours » une fois sa partie finie : tout de suite hors partie,
   à sa dernière bille de Plinko, à la fin du dernier tour de roulette (gains versés), à sa grille validée ou au
   bout de 2 minutes pour un puzzle (un message l'invite à finir tranquillement). Une notification prévient à
   chaque départ, avec le nombre de joueurs. Attendre le voyant vert « Plus personne ne joue ». La page `/stats`
   reste ouverte aux administrateurs pendant ce temps, pour pouvoir rouvrir le site sans redémarrer.
4. Container Manager → Projet → `jokr` → Arrêter, puis Créer (Build) : le conteneur est recréé avec la
   nouvelle image et les nouvelles migrations sont appliquées au démarrage. Les comptes et l'XP sont conservés ;
   les parties de puzzle en cours sont gardées en base (table `puzzle_saves`), les salons multijoueur sont perdus.
   Pendant le redémarrage, les joueurs déjà venus sur le site voient le même écran « Mise à jour en cours »
   (gardé par leur navigateur, `public/sw.js`) au lieu de la page d'erreur du NAS, puis reviennent à l'accueil
   tout seuls. Le redémarrage rouvre le site : rien à faire après.
5. Optionnel : Image → supprimer l'ancienne image devenue inutilisée.

### Sauvegarde

Le plus sûr est un export SQL de la base, par exemple en SSH depuis le dossier du projet :

```bash
docker compose exec db pg_dump -U jokr jokr > jokr-backup.sql
```

### Variables de l'image

Celles de `backend/.env.example`, plus quelques-unes déjà réglées dans l'image :

| Variable         | Valeur dans l'image | Rôle                                                   |
|------------------|---------------------|--------------------------------------------------------|
| `API_PREFIX`     | `/api`              | préfixe des routes de l'API (vide en dev)              |
| `STATIC_DIR`     | `/app/public`       | front compilé servi par le serveur                     |
| `MIGRATIONS_DIR` | `/app/migrations`   | migrations appliquées au démarrage                     |
| `TRUST_PROXY`    | (compose : `1`)     | nombre de proxys devant le serveur, pour la vraie IP    |

### Connexion avec Google et Discord

Facultative : un bouton n'apparaît que si ses deux identifiants sont définis. `APP_URL` (adresse publique
du site, ex. `https://jokr.ton-domaine`, ou `http://localhost:5173` en dev) devient alors obligatoire.

- **Google** : [console.cloud.google.com](https://console.cloud.google.com/apis/credentials) → Créer des
  identifiants → ID client OAuth → « Application Web ». URI de redirection autorisée :
  `<APP_URL>/auth/callback/google`. Copier l'ID et le code secret dans `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
  Configurer aussi l'écran de consentement (nom JokR, champs `email` et `profile`) et le publier.
- **Discord** : [discord.com/developers/applications](https://discord.com/developers/applications) →
  New Application → OAuth2. Ajouter la redirection `<APP_URL>/auth/callback/discord`, puis copier
  Client ID et Client Secret dans `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`.

Fonctionnement :
- première connexion : si l'email (vérifié chez Google / Discord) correspond à un compte JokR, le compte
  externe y est lié ; sinon le joueur choisit son pseudo et un compte sans mot de passe est créé ;
- depuis le profil, un joueur peut lier ou retirer ses comptes, et créer un mot de passe ;
- les comptes liés sont dans la table `user_identities` (pour Discord, `provider_user_id` = id Discord).

Administrateurs : colonne `users.is_admin` en base, effet immédiat (sans redémarrer). Ils voient l'icône
Statistiques dans le header et la page `/stats`.

```sql
update users set is_admin = true  where username = 'pseudo';  -- ajouter
update users set is_admin = false where username = 'pseudo';  -- retirer
```

## Déploiement sur le VPS (jokr.in)

Le VPS (OVHcloud, Debian 13) fait tourner Docker avec deux projets compose, copiés dans [`deploy/vps/`](deploy/vps) :

- `/srv/caddy` : [Caddy](https://caddyserver.com) reçoit tout le trafic web (ports 80 et 443), obtient et renouvelle
  seul les certificats HTTPS, et renvoie chaque domaine vers son projet. Un site = un fichier dans `sites/`
  (ex : `sites/jokr.caddy`), puis `sudo docker compose -p caddy exec caddy caddy reload --config /etc/caddy/Caddyfile`.
- `/srv/jokr` : le site et sa base, comme sur le NAS, avec un `.env` (copie de `deploy/.env.example`).
  Aucun port n'est ouvert : le site rejoint le réseau Docker partagé `web` sous le nom `jokr-app`, que Caddy utilise.

Le serveur n'accepte que les connexions SSH par clé (pas de mot de passe, pas de `root`), le pare-feu `ufw`
n'ouvre que SSH, HTTP et HTTPS, `fail2ban` bloque les robots SSH, et les mises à jour de sécurité s'installent seules.

### Mettre à jour (`pnpm deploy:vps`)

```bash
pnpm deploy:vps
```

Même déroulé que `pnpm deploy:nas` (fermeture du site, redémarrage du seul conteneur du site, attente de
`/api/ping`, nettoyage), avec les mêmes options `--yes`, `--skip-build` et `--rollback`. Une différence :
l'image est **construite sur le VPS**, à partir du **dernier commit** (`git archive HEAD`), sans Docker Desktop.
Les changements non commités ne partent donc pas : le script prévient s'il y en a.

Réglages : copier `deploy/vps.example.json` en `deploy/vps.json` (ignoré par git), avec `"build": "remote"`.
`host` peut être un alias de `~/.ssh/config`, par exemple :

```
Host jokr-vps
    HostName 57.129.205.16
    User debian
    IdentityFile ~/.ssh/id_ed25519_jokr_vps
    IdentitiesOnly yes
```

## Fonctionnement

- **Comptes** : le mot de passe est haché en SHA-256 dans le navigateur, puis avec bcrypt côté serveur.
  La connexion renvoie un JWT (valable 7 jours), envoyé ensuite dans l'en-tête `Authorization: Bearer …`.
- **XP** : elle est toujours calculée et attribuée par le serveur. Le serveur garde chaque grille générée
  (`gameId`) et n'accepte qu'une solution de cette grille, une seule fois.
- **Grilles** : générées par le serveur, toujours à solution unique (résolvables par déduction, sans hasard).
  Les plages de difficulté proposées sont celles que le générateur atteint exactement en moins de 100 ms.
- **Crédits** : chaque puzzle fini rapporte de 1 à 3 crédits selon la difficulté choisie (tiers de la plage
  de cases à remplir proposée pour la taille). Ils serviront à miser sur les jeux de hasard.
  Calcul dans `backend/src/utils/credits.ts`.
- **Niveaux** : le niveau du compte (jamais remis à zéro) donne le contour de l'icône de profil. Passer du
  niveau `n` au suivant demande `100 + 17 × n²` XP : rapide au début, très dure à la fin. Les joueurs les
  plus assidus (~6 000 XP par jour) atteignent le niveau 100 en ~2,5 ans ; un joueur du quotidien (~600 XP
  par jour) le niveau 10 en ~10 jours et le 20 en ~2,5 mois. Les niveaux par jeu gardent l'ancienne
  courbe, `ceil(2050 × (1 − e^(−n/20)))` (elle se stabilise vers 2 050 XP par niveau).
  Les formules sont dans `backend/src/utils/leveling.ts` et `src/Services/leveling.ts`. Au passage à cette
  courbe (migration 1.0.84), le niveau de chaque compte a été recalculé à partir de toute son XP.
- **Saisons** : trois mois chacune (Hiver : 1er décembre → 28 février). Toute l'XP gagnée fait aussi monter
  le niveau de saison (500 XP par niveau, jusqu'au 100, table `season_progress`), qui repart à 1 à la saison
  suivante. Il donne le numéro et la couleur de la pastille de l'icône : une teinte tous les 10 niveaux.
  Chaque niveau de saison donne une récompense, à récupérer d'un clic sur sa carte (passe de saison façon passe de
  combat, page `/saison`, `POST /seasons/claim`, `season_progress.claimed_levels`), de plus en plus grosse à chaque dizaine : crédits, coffres de crédits, un peu d'XP du compte, tickets
  de la loterie de la semaine (`lottery_bonus_tickets`, source `season`), tours de roue en plus (`users.bonus_spins`,
  utilisés une fois les tours du jour faits), et un objet de la saison tous les 10 niveaux (il se gagne, il ne
  s'achète pas ; déjà possédé : 150 crédits), plus 2 000 crédits au niveau 100. Chaque niveau a une rareté (commune
  à mythique). Barème dans `seasonReward` ; `season_progress.claimed_levels` retient les niveaux récupérés.
  Celles qui ne sont pas récupérées à la fin de la saison sont données le lendemain à minuit, avec une notification
  (`services/seasonScheduler.ts`).
  Niveaux de saison (`/saison/niveaux`) : 10 mondes de 20 niveaux, un niveau de chacun des 19 jeux puis un boss
  (à faire dans l'ordre : chaque niveau s'ouvre après le précédent, les suivants restent cachés ; le boss rapporte
  double plus un coffre de 100 crédits et ouvre le monde suivant).
  Les grilles sont tirées dans les banques du mode Niveaux, du premier dixième (monde 1) au dernier (monde 10),
  avec un tirage propre à chaque saison (`backend/src/utils/seasonLevels.ts`, table `season_level_progress`).
  Règles dans `backend/src/utils/seasons.ts`, plan complet dans `docs/plan-saisons.md`.
- **Statistiques** : chaque partie lancée est enregistrée dans `game_sessions` (invités compris) : jeu, mode
  (libre, défi du jour, défi rejoué), joueur, appareil (lu dans le User-Agent), réglages, début, fin,
  grilles fausses envoyées. Une partie non finie après 6 h compte comme abandonnée. La dernière activité
  des joueurs est notée (`users.last_seen_at`). L'accueil trie les jeux par parties lancées sur 30 jours.
  La page `/stats` (administrateur) affiche tout et exporte les données brutes (JSON, ou CSV des parties).

## API

| Méthode | Route                      | Auth      | Rôle                                      |
|---------|----------------------------|-----------|-------------------------------------------|
| GET     | `/ping`                    | –         | healthcheck                               |
| GET     | `/games/list`              | –         | liste des jeux, les plus joués d'abord    |
| GET     | `/games/getBaseXp/:code`   | –         | XP de base d'un jeu                       |
| POST    | `/users/register`          | –         | inscription (limitée à 5/h par IP)        |
| POST    | `/users/login`             | –         | connexion (limitée à 10/15 min par IP)    |
| GET     | `/users/me`                | requise   | profil du joueur connecté                 |
| GET     | `/users/me/results`        | requise   | ses parties gagnées (`?limit=&offset=`)   |
| PUT     | `/users/me/password`       | requise   | change son mot de passe                   |
| PUT     | `/users/me/avatar`         | requise   | `{ avatar }` : change son icône de profil |
| DELETE  | `/users/me`                | requise   | supprime son compte (mot de passe ou pseudo requis) |
| GET     | `/users/oauth/providers`   | –         | fournisseurs configurés (`google`, `discord`) |
| POST    | `/users/oauth/:provider/start` | optionnel | `{ mode: "login" \| "link" }` → `{ url, state }` |
| POST    | `/users/oauth/:provider/callback` | optionnel | `{ code, state }` → connexion, choix du pseudo ou liaison |
| POST    | `/users/oauth/complete`    | –         | `{ signupToken, username }` → crée le compte |
| DELETE  | `/users/me/identities/:provider` | requise | retire un compte lié              |
| GET     | `/users/:userId`           | –         | profil public (sans email)                |
| GET     | `/gameStats/user/:userId`  | –         | stats par jeu d'un joueur                 |
| GET     | `/sudoku/settings`         | –         | plage de cases à remplir et XP proposées  |
| POST    | `/sudoku/generateSudoku`   | –         | nouvelle grille → `{ gameId, grid }`      |
| GET     | `/sudoku/games/:gameId`    | –         | partie en cours (pour la reprendre)       |
| POST    | `/sudoku/validateSudoku`   | optionnel | valide `{ gameId, grid }`, XP si connecté |
| GET     | `/binero/settings`         | –         | tailles, plages et XP proposées           |
| POST    | `/binero/generate`         | –         | `{ size, emptyCells }` → `{ gameId, grid }` |
| GET     | `/binero/games/:gameId`    | –         | partie en cours (pour la reprendre)       |
| POST    | `/binero/validate`         | optionnel | valide `{ gameId, grid }`, XP si connecté |
| GET     | `/rikudo/settings`         | –         | tailles, plages et XP proposées           |
| POST    | `/rikudo/generate`         | –         | `{ size, emptyCells }` → `{ gameId, puzzle: { radius, cells, links } }` |
| GET     | `/rikudo/games/:gameId`    | –         | partie en cours (pour la reprendre)       |
| POST    | `/rikudo/validate`         | optionnel | valide `{ gameId, values }`, XP si connecté |
| GET     | `/tectonic/settings`       | –         | tailles, plages et XP proposées           |
| POST    | `/tectonic/generate`       | –         | `{ size, emptyCells }` → `{ gameId, puzzle: { width, height, regions, cells } }` |
| GET     | `/tectonic/games/:gameId`  | –         | partie en cours (pour la reprendre)       |
| POST    | `/tectonic/validate`       | optionnel | valide `{ gameId, values }`, XP si connecté |
| GET     | `/galaxies/settings`       | –         | tailles, murs donnés possibles et XP      |
| POST    | `/galaxies/generate`       | –         | `{ size, hints }` → `{ gameId, puzzle: { width, height, dots, walls } }` |
| GET     | `/galaxies/games/:gameId`  | –         | partie en cours (pour la reprendre)       |
| POST    | `/galaxies/validate`       | optionnel | valide `{ gameId, regions }`, XP si connecté |
| GET     | `/shikaku/settings`        | –         | tailles, rectangles donnés possibles et XP |
| POST    | `/shikaku/generate`        | –         | `{ size, hints }` → `{ gameId, puzzle: { width, height, clues, rects } }` |
| GET     | `/shikaku/games/:gameId`   | –         | partie en cours (pour la reprendre)       |
| POST    | `/shikaku/validate`        | optionnel | valide `{ gameId, regions }`, XP si connecté |
| GET     | `/queens/settings`         | –         | tailles, dames données possibles et XP    |
| POST    | `/queens/generate`         | –         | `{ size, hints }` → `{ gameId, puzzle: { size, regions, queens } }` |
| GET     | `/queens/games/:gameId`    | –         | partie en cours (pour la reprendre)       |
| POST    | `/queens/validate`         | optionnel | valide `{ gameId, queens }`, XP si connecté |
| GET     | `/daily`                   | optionnel | défis du jour (et résultats du joueur)    |
| POST    | `/daily/:game/start`       | oui       | commence le défi du jour                  |
| GET     | `/daily/history?month=`    | optionnel | défis d'un mois (AAAA-MM), aujourd'hui compris |
| POST    | `/daily/:game/replay/:date`| oui       | rejoue un défi passé (partie normale)     |
| GET     | `/daily/:game/leaderboard` | optionnel | meilleurs temps du jour (`?date=` passée) |
| GET     | `/leaderboard/xp`          | optionnel | classement par XP globale                 |
| GET     | `/leaderboard/games/:game` | optionnel | classement d'un jeu                       |
| GET     | `/stats`                   | admin     | tous les chiffres de la page Statistiques |
| GET     | `/stats/export`            | admin     | données brutes (sans email ni mot de passe) |
