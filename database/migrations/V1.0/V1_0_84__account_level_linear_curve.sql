-- Nouvelle courbe du niveau de compte (voir backend/src/utils/leveling.ts) :
--   ancienne : XP pour passer du niveau n au suivant = ceil(2050 × (1 − e^(−n / 20)))
--   nouvelle : 100 + 17 × n² (niveau 100 en ~2,5 ans pour les plus assidus, au lieu d'~1 mois)
-- Le niveau de chaque joueur est recalculé à partir de toute l'XP qu'il a gagnée au moment de la mise à jour :
--   XP totale = somme des anciens coûts des niveaux 1 à (niveau − 1) + XP dans le niveau en cours
--   nouveau niveau = le plus haut niveau L tel que la somme des nouveaux coûts de 1 à L − 1 (100 (L − 1) + 17 (L − 1) L (2L − 1) / 6)
--   ne dépasse pas l'XP totale ; le reste devient l'XP dans ce niveau.
-- Les joueurs redescendent donc de niveau (et de contour de profil), sans perdre d'XP.
-- Les niveaux par jeu (game_stats) gardent l'ancienne courbe : rien à changer pour eux.

with totals as (
    select id,
           user_xp::bigint + coalesce((select sum(ceil(2050 * (1 - exp(-n / 20.0))))
                                       from generate_series(1, user_level - 1) n), 0)::bigint as total
    from users
),
levels as (
    select id, total,
           (select max(l) from generate_series(1, 1000) l where (100::bigint * (l - 1) + 17::bigint * (l - 1) * l * (2 * l - 1) / 6) <= total) as level
    from totals
)
update users u
set user_level = levels.level,
    user_xp    = (levels.total - (100::bigint * (levels.level - 1) + 17::bigint * (levels.level - 1) * levels.level * (2 * levels.level - 1) / 6))::int
from levels
where u.id = levels.id;

-- Fond de palier porté (tier-*, voir TIER_GRADIENTS dans src/Services/shopCatalog.ts) que le nouveau niveau
-- n'atteint plus : retour au fond par défaut.
update users
set background = null
where background in (
    select 'tier-' || slug
    from (values ('copper', 5), ('silver', 10), ('gold', 15), ('emerald', 20), ('ruby', 30), ('sapphire', 40),
                 ('amethyst', 50), ('obsidian', 60), ('diamond', 70), ('opal', 80), ('nebula', 90),
                 ('platinum', 100)) as tiers (slug, min_level)
    where min_level > users.user_level
);
