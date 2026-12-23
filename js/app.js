import { supabase } from "./supabase-config.js?v=1";


/* =========================
   ÉLÉMENTS DE L'INTERFACE
========================= */

const loginScreen = document.getElementById("login-screen");
const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");

const app = document.getElementById("app");
const appMessage = document.getElementById("app-message");
const logoutButton = document.getElementById("logout-button");

const loginButton = loginForm.querySelector("button");


/* =========================
   ZONES INITIALES
========================= */

const ZONES = [
    {
        zone_key: "enfants",
        name: "Côté enfants",
        display_order: 1,
        is_rotating: true
    },
    {
        zone_key: "parents",
        name: "Côté parents",
        display_order: 2,
        is_rotating: true
    },
    {
        zone_key: "cuisine",
        name: "Côté cuisine",
        display_order: 3,
        is_rotating: true
    },
    {
        zone_key: "buanderie",
        name: "Côté buanderie",
        display_order: 4,
        is_rotating: true
    },
    {
        zone_key: "second_etage",
        name: "Second étage",
        display_order: 5,
        is_rotating: false
    }
];


/* =========================
   INITIALISATION SUPABASE
========================= */

async function initialiser(user) {

    const zones = ZONES.map(zone => ({
        ...zone,
        user_id: user.id
    }));

    const [zonesResult, settingsResult] = await Promise.all([

        supabase
            .from("sohome_zones")
            .upsert(zones, {
                onConflict: "user_id,zone_key",
                ignoreDuplicates: true
            }),

        supabase
            .from("sohome_settings")
            .upsert(
                { user_id: user.id },
                {
                    onConflict: "user_id",
                    ignoreDuplicates: true
                }
            )
    ]);

    if (zonesResult.error) throw zonesResult.error;

    if (settingsResult.error) throw settingsResult.error;
}


/* =========================
   GESTION DES DATES
========================= */

function obtenirLundi() {

    const parties = new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const valeurs = Object.fromEntries(
        parties.map(partie => [
            partie.type,
            partie.value
        ])
    );

    const date = new Date(Date.UTC(
        Number(valeurs.year),
        Number(valeurs.month) - 1,
        Number(valeurs.day)
    ));

    const jour = date.getUTCDay();

    date.setUTCDate(
        date.getUTCDate() - ((jour + 6) % 7)
    );

    return date.toISOString().slice(0, 10);
}


/* =========================
   OUTILS D'AFFICHAGE
========================= */

function creerElement(tag, classe, texte) {

    const element = document.createElement(tag);

    if (classe) element.className = classe;

    if (texte !== undefined) {
        element.textContent = texte;
    }

    return element;
}

function afficherTexte(id, texte) {

    const conteneur = document.getElementById(id);

    conteneur.replaceChildren(
        creerElement("p", "secondary-text", texte)
    );
}

function adapterRubriques() {

    const ordinateur = window.matchMedia(
        "(min-width: 761px)"
    ).matches;

    document.querySelectorAll(".section").forEach(section => {

        section.open = ordinateur
            || section.classList.contains("section-week");

    });
}


/* =========================
   LECTURE DE MON ESSENTIEL
========================= */

async function chargerSemaine(user) {

    const lundi = obtenirLundi();

    const conteneur = document.getElementById("week-content");

    conteneur.replaceChildren();

    const { data: semaine, error } = await supabase
        .from("weeks")
        .select("week_start,week_type")
        .eq("user_id", user.id)
        .eq("week_start", lundi)
        .maybeSingle();

    if (error) throw error;

    const date = new Date(lundi + "T12:00:00Z");

    const dateFormatee = date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC"
    });

    conteneur.append(
        creerElement(
            "p",
            "secondary-text",
            "Semaine du " + dateFormatee
        ),
        creerElement(
            "h3",
            "",
            semaine?.week_type || "À définir"
        )
    );

    await afficherTexteProgramme(semaine, conteneur, user);
}

async function afficherTexteProgramme(
    semaine,
    conteneur,
    user
) {

    const { data: settings, error } = await supabase
        .from("sohome_settings")
        .select("eligible_week_types")
        .eq("user_id", user.id)
        .single();

    if (error) {

        conteneur.append(
            creerElement(
                "p",
                "",
                "Impossible de lire les paramètres."
            )
        );

        return;
    }

    const type = semaine?.week_type || "À définir";

    const active = settings.eligible_week_types.includes(type);

    conteneur.append(
        creerElement(
            "p",
            "secondary-text",
            active
                ? "Le programme de ménage sera disponible ici."
                : "Aucun programme de ménage prévu cette semaine."
        )
    );
}


/* =========================
   AFFICHAGE DES ZONES
========================= */

async function chargerZones(user) {

    const [zonesResult, tasksResult] = await Promise.all([

        supabase
            .from("sohome_zones")
            .select("*")
            .eq("user_id", user.id)
            .order("display_order"),

        supabase
            .from("sohome_tasks")
            .select("zone_key")
            .eq("user_id", user.id)
            .eq("is_archived", false)
    ]);

    if (zonesResult.error) throw zonesResult.error;

    if (tasksResult.error) throw tasksResult.error;

    const grille = creerElement("div", "zone-grid");

    for (const zone of zonesResult.data) {

        const nombre = tasksResult.data.filter(
            tache => tache.zone_key === zone.zone_key
        ).length;

        const carte = creerElement("div", "zone-card");

        carte.dataset.zone = zone.zone_key;

        carte.append(
            creerElement(
                "span",
                "zone-name",
                zone.name
            ),
            creerElement(
                "span",
                "zone-info",
                nombre + (nombre > 1 ? " tâches" : " tâche")
            )
        );

        if (zone.is_rotating) {

            grille.append(carte);

        } else {

            document.getElementById("upstairs-content")
                .replaceChildren(carte);

        }
    }

    document.getElementById("zones-content")
        .replaceChildren(grille);
}


/* =========================
   OUVERTURE DE L'APPLICATION
========================= */

async function ouvrirApplication(user) {

    loginScreen.hidden = true;
    app.hidden = false;

    logoutButton.disabled = true;

    appMessage.textContent = "Chargement de So’Home…";

    adapterRubriques();

    afficherTexte(
        "windows-content",
        "Vitres à initialiser."
    );

    afficherTexte(
        "beds-content",
        "Chambres à initialiser."
    );

    afficherTexte(
        "history-content",
        "L’historique sera disponible ici."
    );

    try {

        await initialiser(user);

        await Promise.all([
            chargerSemaine(user),
            chargerZones(user)
        ]);

        appMessage.textContent =
            "Connexion à Supabase réussie.";

    } catch (error) {

        console.error(error);

        appMessage.textContent =
            "Erreur de chargement : " + error.message;

    } finally {

        logoutButton.disabled = false;
    }
}


/* =========================
   CONNEXION
========================= */

loginForm.addEventListener("submit", async event => {

    event.preventDefault();

    loginButton.disabled = true;

    loginMessage.textContent = "Connexion en cours…";

    try {

        const email = document.getElementById("email")
            .value.trim();

        const password = document.getElementById("password")
            .value;

        const { data, error } = await supabase.auth
            .signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        document.getElementById("password").value = "";

        loginMessage.textContent = "";

        await ouvrirApplication(data.user);

    } catch (error) {

        loginMessage.textContent =
            "Connexion impossible : " + error.message;

    } finally {

        loginButton.disabled = false;
    }
});


/* =========================
   DÉCONNEXION
========================= */

logoutButton.addEventListener("click", async () => {

    logoutButton.disabled = true;

    const { error } = await supabase.auth.signOut({
        scope: "local"
    });

    document.querySelectorAll(".section-content")
        .forEach(element => element.replaceChildren());

    app.hidden = true;
    loginScreen.hidden = false;

    appMessage.textContent = "";

    loginMessage.textContent = error
        ? "Session locale fermée. Erreur serveur : " + error.message
        : "";

    logoutButton.disabled = false;
});


/* =========================
   RESTAURATION DE SESSION
========================= */

async function demarrer() {

    loginButton.disabled = true;

    try {

        const { data, error } = await supabase.auth
            .getSession();

        if (error) throw error;

        if (data.session) {

            const resultat = await supabase.auth.getUser();

            if (resultat.error) throw resultat.error;

            await ouvrirApplication(resultat.data.user);
        }

    } catch (error) {

        loginMessage.textContent =
            "Merci de te reconnecter.";

    } finally {

        loginButton.disabled = false;
    }
}

demarrer();
