-- Passe de saison : les récompenses ne sont plus remises toutes seules, le joueur clique dessus pour les récupérer
-- (dans l'ordre qu'il veut). claimed_levels : niveaux dont la récompense est récupérée ; remplace rewarded_level
-- (les niveaux 2 à rewarded_level, déjà remis, sont comptés comme récupérés).
alter table season_progress
    add column claimed_levels smallint[] not null default '{}';

update season_progress
set claimed_levels = array(select generate_series(2, rewarded_level)::smallint)
where rewarded_level >= 2;

alter table season_progress
    drop column rewarded_level;
