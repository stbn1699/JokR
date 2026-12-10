-- Passe de saison (voir backend/src/utils/seasons.ts) : chaque niveau de saison atteint donne une récompense.
-- rewarded_level : dernier niveau dont la récompense a été remise (1 : aucune, le niveau 1 est celui de départ).
-- Les joueurs qui ont déjà des niveaux (XP reprise depuis le 1er décembre) les reçoivent à leur prochain passage.
alter table season_progress
    add column rewarded_level smallint not null default 1;

-- Tours de roue gagnés en plus (passe de saison) : utilisés quand les tours du jour sont épuisés
alter table users
    add column bonus_spins integer not null default 0 check (bonus_spins >= 0);
