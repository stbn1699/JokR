import type {ReactNode} from "react";
import {Navigate} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import Loader from "../Loader/Loader.tsx";

/**
 * Multijoueur en test (beta de la version 6) : réservé aux administrateurs. Les autres (invités compris) retournent
 * à l'accueil ; le serveur refuse aussi leurs requêtes (routes/Multi.routes.ts).
 */
export default function BetaGate({children}: { children: ReactNode }) {
    const {isLoggedIn, isAdmin, username} = useAuth();
    if (!isLoggedIn) return <Navigate to="/" replace/>;
    // profil pas encore chargé : on ne sait pas encore si le joueur est administrateur
    if (!username) return <Loader/>;
    if (!isAdmin) return <Navigate to="/" replace/>;
    return children;
}
