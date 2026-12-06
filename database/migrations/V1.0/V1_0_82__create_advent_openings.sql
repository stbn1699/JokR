-- Calendrier de l'avent (voir backend/src/utils/advent.ts) : une ligne par case ouverte, par joueur et par année.
-- La clé primaire empêche d'ouvrir deux fois la même case, même avec deux requêtes à la fois.
-- credits, xp, item_id : ce que la case a vraiment donné (un objet déjà possédé est remplacé par des crédits).
create table advent_openings
(
    user_id   uuid        not null references users (id) on delete cascade,
    year      smallint    not null,
    day       smallint    not null check (day between 1 and 24),
    credits   integer     not null default 0,
    xp        integer     not null default 0,
    item_id   varchar(128),
    opened_at timestamptz not null default now(),
    primary key (user_id, year, day)
);
