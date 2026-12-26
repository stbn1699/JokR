/**
 * Page « Crédits et sources » (/credits) : les sons, images, données et logiciels faits par d'autres, avec leur licence.
 * Les listes sont dans credits.ts ; les photographes viennent directement des décors (Levels/photos.ts).
 * Reprend la mise en page des pages Nouveautés et Confidentialité.
 */

import "../Changelog/Changelog.scss";
import "../Privacy/PrivacyPage.scss";
import "./CreditsPage.scss";
import {useLocation, useNavigate} from "react-router-dom";
import {PHOTOS} from "../Levels/photos.ts";
import {type Credit, DATA, IMAGES, SOFTWARE, SOUNDS} from "./credits.ts";

const Ext = ({href, children}: { href: string; children: string }) =>
    <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

// Un lien par photographe : vers sa première photo utilisée
const PHOTOGRAPHERS = [...new Map(Object.values(PHOTOS).flat().reverse().map(p => [p.author, p.page]))]
    .sort(([a], [b]) => a.localeCompare(b, "fr"));

const List = ({credits}: { credits: Credit[] }) => (
    <ul>
        {credits.map(c => (
            <li key={c.url}>
                <Ext href={c.url}>{c.name}</Ext>{c.by && <>, de <b>{c.by}</b></>} : {c.use}.{" "}
                <span className="credits-license">Licence <Ext href={c.license.url}>{c.license.name}</Ext></span>
            </li>
        ))}
    </ul>
);

export default function CreditsPage() {
    const navigate = useNavigate();
    // Arrivé directement sur la page (lien partagé, rafraîchissement) : pas de page précédente dans le site
    const hasPrevious = useLocation().key !== "default";

    return (
        <main className="changelog privacy credits">
            <div className="changelog-column">
                <button type="button" className="changelog-back" onClick={() => (hasPrevious ? navigate(-1) : navigate("/"))}>
                    ← Retour
                </button>
                <section className="changelog-card">
                    <h1>Crédits et sources</h1>
                    <p className="changelog-current">Merci à toutes les personnes dont le travail fait vivre JokR</p>

                    <article className="changelog-version">
                        <h2>Sons du billard, du morpion, du Quatre en ligne, du Yams et de Chromo</h2>
                        <p>De vrais enregistrements partagés sur Freesound, dont on a découpé de courts extraits. Les autres sons
                            de JokR sont fabriqués par le site.</p>
                        <List credits={SOUNDS}/>
                    </article>

                    <article className="changelog-version">
                        <h2>Photos</h2>
                        <p>
                            Les décors des niveaux et de la saison viennent d'<Ext href="https://unsplash.com/">Unsplash</Ext>
                            {" "}(<Ext href="https://unsplash.com/license">licence Unsplash</Ext>). Merci à :
                        </p>
                        <p className="credits-people">
                            {PHOTOGRAPHERS.map(([author, page], i) => (
                                <span key={author}>{i > 0 && ", "}<Ext href={page}>{author}</Ext></span>
                            ))}.
                        </p>
                    </article>

                    <article className="changelog-version">
                        <h2>Icônes et police</h2>
                        <List credits={IMAGES}/>
                    </article>

                    <article className="changelog-version">
                        <h2>Mots et questions</h2>
                        <List credits={DATA}/>
                    </article>

                    <article className="changelog-version">
                        <h2>Logiciels libres</h2>
                        <List credits={SOFTWARE}/>
                    </article>
                </section>
            </div>
        </main>
    );
}
