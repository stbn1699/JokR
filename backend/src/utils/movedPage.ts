/*
 * Page « JokR change d'adresse ! » servie par l'ancien serveur (middleware/moved.ts).
 * Page autonome et légère : pas de script du site, seulement le logo, la police et le bouton vers la nouvelle adresse.
 * Elle porte <meta name="jokr-app"> : le service worker (public/sw.js) la reconnaît comme une page du site.
 */

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** Adresse sur le nouveau site : même chemin que la page demandée (un lien partagé arrive au bon endroit). */
export function newAddress(to: string, originalUrl: string): string {
    const path = originalUrl.startsWith("/") && !originalUrl.startsWith("//") ? originalUrl : "/";
    return `${to}${path === "/" ? "" : path}`;
}

export function movedPage(to: string, originalUrl: string): string {
    const target = escapeHtml(newAddress(to, originalUrl));
    const host = escapeHtml(new URL(to).host);
    return `<!doctype html>
<html lang="fr">
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <meta name="jokr-app" content="moved"/>
    <meta name="robots" content="noindex"/>
    <link rel="canonical" href="${target}"/>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg"/>
    <title>JokR change d'adresse ! · ${host}</title>
    <style>
        @font-face {
            font-family: "Josefin Slab";
            font-weight: 500;
            src: url("/JosefinSlab.woff2") format("woff2");
        }

        :root {
            color-scheme: dark;
        }

        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1.4rem;
            padding: 1.5rem;
            box-sizing: border-box;
            background: radial-gradient(circle at 50% 40%, #1e293b, #020617 70%);
            color: #f8fafc;
            font-family: "Josefin Slab", Georgia, serif;
            text-align: center;
        }

        img {
            width: min(20rem, 70vw);
        }

        h1 {
            margin: 0;
            font-size: clamp(2rem, 6vw, 3rem);
        }

        p {
            margin: 0;
            max-width: 34rem;
            font-size: clamp(1.15rem, 3.2vw, 1.5rem);
            line-height: 1.4;
            color: #cbd5e1;
        }

        strong {
            color: #f8fafc;
        }

        a.go {
            margin-top: 0.4rem;
            padding: 0.8rem 1.8rem;
            border-radius: 999px;
            background: #f43f5e;
            color: #fff;
            font-size: clamp(1.3rem, 3.6vw, 1.7rem);
            font-weight: 500;
            text-decoration: none;
            box-shadow: 0 0.4rem 1.4rem rgba(244, 63, 94, 0.35);
            transition: transform 0.15s ease, background 0.15s ease;
        }

        a.go:hover, a.go:focus-visible {
            background: #e11d48;
            transform: translateY(-2px);
        }

        small {
            font-size: 1rem;
            color: #94a3b8;
        }
    </style>
</head>
<body>
<img src="/JokR_Logo_Full_Outline.png" alt="JokR"/>
<h1>JokR change d'adresse !</h1>
<p>JokR s'installe sur <strong>${host}</strong>. Ton compte, ton XP et ta progression t'y attendent : connecte-toi
    avec les mêmes identifiants.</p>
<a class="go" href="${target}">Aller sur ${host}</a>
<small>Pense à mettre à jour tes favoris, ou à réinstaller l'appli depuis ${host}.</small>
<script>
    // Pour tester ce serveur : jokr.test("clé") dans la console rouvre le vrai site sur ce navigateur, jokr.quitter() le referme
    window.jokr = {
        async test(key) {
            const res = await fetch("/__moved/test", {
                method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({key: String(key)}),
            });
            if (!res.ok) return "Clé refusée";
            location.reload();
            return "Accès test activé";
        },
        async quitter() {
            await fetch("/__moved/quitter", {method: "POST"});
            location.reload();
            return "Accès test retiré";
        },
    };
</script>
</body>
</html>
`;
}
