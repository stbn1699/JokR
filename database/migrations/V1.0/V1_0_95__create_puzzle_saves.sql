-- Parties de puzzle en cours (voir backend/src/services/puzzleSaves.ts) : grille, état et temps passé, pour les reprendre
-- plus tard ou sur un autre appareil. La ligne est effacée quand la partie est terminée.
create table puzzle_saves
(
    game_id    uuid        primary key,
    game_code  varchar(32) not null,
    -- null pour un invité (sa partie se retrouve par son identifiant, gardé dans son navigateur)
    user_id    uuid        references users (id) on delete cascade,
    -- ce que joue la partie (« daily:SUDOKU:2026-12-20 »), null pour une partie libre
    slot       varchar(120),
    -- partie telle que le serveur la garde en mémoire
    state      jsonb       not null,
    -- temps compté jusqu'à seen_at, en ms ; paused : le joueur a quitté la page
    played_ms  bigint      not null,
    seen_at    timestamptz not null,
    paused     boolean     not null,
    created_at timestamptz not null
);

-- Une seule partie en cours par joueur pour un même défi ou niveau
create unique index puzzle_saves_slot_idx on puzzle_saves (user_id, slot) where slot is not null;
create index puzzle_saves_seen_idx on puzzle_saves (seen_at);
