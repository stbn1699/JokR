-- Niveaux de saison (voir backend/src/utils/seasonLevels.ts) : 200 niveaux par saison, réussis par chaque joueur avec
-- son meilleur temps (slot : numéro du niveau de saison, de 1 à 200). XP et crédits à la première réussite seulement.
create table season_level_progress
(
    user_id      uuid        not null references users (id) on delete cascade,
    season_id    varchar(32) not null,
    slot         smallint    not null,
    best_ms      integer     not null,
    completed_at timestamptz not null default now(),
    primary key (user_id, season_id, slot)
);
