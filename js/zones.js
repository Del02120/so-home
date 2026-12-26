import { supabase } from "./supabase-config.js?v=1";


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


/* =========================
   AFFICHAGE DES TÂCHES
========================= */

function afficherTaches(zone, taches, panneau) {

    panneau.replaceChildren();

    panneau.dataset.zone = zone.zone_key;

    const titre = creerElement(
        "h3",
        "zone-detail-title",
        zone.name
    );

    const liste = creerElement(
        "ul",
        "zone-task-list"
    );

    for (const tache of taches) {

        const ligne = creerElement(
            "li",
            "zone-task-row",
            tache.title
        );

        ligne.dataset.taskId = tache.id;

        liste.append(ligne);
    }

    panneau.append(titre);

    if (taches.length === 0) {

        panneau.append(
            creerElement(
                "p",
                "secondary-text",
                "Aucune tâche dans cette zone."
            )
        );

    } else {

        panneau.append(liste);
    }

    panneau.hidden = false;
}


/* =========================
   CARTES DES ZONES
========================= */

function afficherGroupe(
    zones,
    taches,
    conteneur,
    identifiant
) {

    const grille = creerElement(
        "div",
        "zone-grid"
    );

    const panneau = creerElement(
        "div",
        "zone-detail"
    );

    panneau.id = identifiant;
    panneau.hidden = true;

    const boutons = [];

    function fermerPanneau() {

        panneau.hidden = true;

        panneau.replaceChildren();

        boutons.forEach(bouton => {
            bouton.setAttribute(
                "aria-expanded",
                "false"
            );
        });
    }

    for (const zone of zones) {

        const tachesZone = taches.filter(
            tache =>
                tache.zone_key === zone.zone_key
        );

        const nombre = tachesZone.length;

        const carte = creerElement(
            "button",
            "zone-card"
        );

        carte.type = "button";
        carte.dataset.zone = zone.zone_key;

        carte.setAttribute(
            "aria-expanded",
            "false"
        );

        carte.setAttribute(
            "aria-controls",
            identifiant
        );

        carte.append(

            creerElement(
                "span",
                "zone-name",
                zone.name
            ),

            creerElement(
                "span",
                "zone-info",
                nombre + (
                    nombre > 1
                        ? " tâches"
                        : " tâche"
                )
            )

        );

        carte.addEventListener("click", () => {

            const dejaOuvert =
                carte.getAttribute(
                    "aria-expanded"
                ) === "true";

            fermerPanneau();

            if (dejaOuvert) return;

            carte.setAttribute(
                "aria-expanded",
                "true"
            );

            afficherTaches(
                zone,
                tachesZone,
                panneau
            );

        });

        boutons.push(carte);
        grille.append(carte);
    }

    conteneur.replaceChildren(
        grille,
        panneau
    );
}


/* =========================
   CHARGEMENT SUPABASE
========================= */

export async function chargerZones(user) {

    const [zonesResult, tasksResult] =
        await Promise.all([

            supabase
                .from("sohome_zones")
                .select("*")
                .eq("user_id", user.id)
                .order("display_order"),

            supabase
                .from("sohome_tasks")
                .select(
                    "id,zone_key,title,display_order"
                )
                .eq("user_id", user.id)
                .eq("is_archived", false)
                .order("display_order")
                .order("id")

        ]);

    if (zonesResult.error) {
        throw zonesResult.error;
    }

    if (tasksResult.error) {
        throw tasksResult.error;
    }

    const zones = zonesResult.data;
    const taches = tasksResult.data;

    afficherGroupe(

        zones.filter(
            zone => zone.is_rotating
        ),

        taches,

        document.getElementById(
            "zones-content"
        ),

        "zone-detail-rotation"

    );

    afficherGroupe(

        zones.filter(
            zone => !zone.is_rotating
        ),

        taches,

        document.getElementById(
            "upstairs-content"
        ),

        "zone-detail-etage"

    );
}
