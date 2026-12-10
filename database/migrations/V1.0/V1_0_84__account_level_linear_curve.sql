-- Nouvelle courbe du niveau de compte (voir backend/src/utils/leveling.ts) :
--   ancienne : XP pour passer du niveau n au suivant = ceil(2050 × (1 − e^(−n / 20)))
--   nouvelle : 100 + 108 × n (niveau 100 en ~2,5 ans au lieu de ~9 mois)
-- Chaque joueur garde son niveau (donc son contour de profil), avec sa barre remplie au même pourcentage.
-- Les niveaux par jeu (game_stats) gardent l'ancienne courbe : rien à changer pour eux.

update users
set user_xp = least(
        floor(user_xp::numeric / ceil(2050 * (1 - exp(-user_level / 20.0))) * (100 + 108 * user_level)),
        100 + 108 * user_level - 1
    )::int;
