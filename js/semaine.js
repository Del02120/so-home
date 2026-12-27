import { supabase } from "./supabase-config.js?v=1";
import { ouvrirVitresPeriode } from "./vitres.js?v=3";
import { ouvrirDraps } from "./draps.js?v=1";

let retirerEcouteVitres = null;

/* =========================
   MODE TEST TEMPORAIRE
========================= */

// À désactiver après validation des tests.
const MODE_TEST_APERCU = false;


/* =========================
   NOM DES ZONES
========================= */

const NOMS_ZONES = {
    enfants: "Côté enfants",
    parents: "Côté parents",
    cuisine: "Côté cuisine",
    buanderie: "Côté buanderie"
};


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
        parties.map(p => [p.type, p.value])
    );

    const date = new Date(Date.UTC(
        Number(valeurs.year),
        Number(valeurs.month) - 1,
        Number(valeurs.day)
    ));

    date.setUTCDate(
        date.getUTCDate() -
        ((date.getUTCDay() + 6) % 7)
    );

    return date.toISOString().slice(0, 10);
}

function ajouterJours(date, nombre) {

    const resultat = new Date(
        date + "T12:00:00Z"
    );

    resultat.setUTCDate(
        resultat.getUTCDate() + nombre
    );

    return resultat.toISOString().slice(0, 10);
}

function formaterDate(date) {

    return new Date(
        date + "T12:00:00Z"
    ).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC"
    });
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

function creerBouton(texte, classe, action) {

    const bouton = creerElement(
        "button",
        classe,
        texte
    );

    bouton.type = "button";

    bouton.addEventListener("click", action);

    return bouton;
}


/* =========================
   COMMUNICATION SUPABASE
========================= */

async function actionSemaine(
    date,
    action = "read",
    options = {}
) {

    const { data, error } = await supabase.rpc(
        "sohome_dashboard_week_v3",
        {
            p_week: date,
            p_action: action,
            p_zone: options.zone ?? null,
            p_item: options.item ?? null,
            p_done: options.done ?? null,
            p_expected_zone:
                options.expectedZone ?? null
        }
    );

    if (error) throw error;

    return data;
}


/* =========================
   ACCÈS À LA LISTE APPROFONDIE
========================= */

function ouvrirListeApprofondie(zoneKey) {

    if (!NOMS_ZONES[zoneKey]) return;

    const rubrique = document.querySelector(
        ".section-zones"
    );

    const carte = document.querySelector(
        '#zones-content .zone-card[data-zone="' +
        zoneKey + '"]'
    );

    if (!rubrique || !carte) return;

    rubrique.open = true;

    if (
        carte.getAttribute("aria-expanded")
        !== "true"
    ) {
        carte.click();
    }

    rubrique.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


/* =========================
   MA SEMAINE
========================= */

export async function chargerSemaine(user) {

    const conteneur = document.getElementById(
        "week-content"
    );

    const lundiActuel = obtenirLundi();

    let enCours = false;
let dateAffichee = lundiActuel;

if (retirerEcouteVitres) {
    retirerEcouteVitres();
}

function actualiserBandeauVitres() {

    if (
        enCours ||
        document.getElementById("app").hidden
    ) return;

    charger(dateAffichee);
}

window.addEventListener(
    "sohome-vitres-change",
    actualiserBandeauVitres
);

window.addEventListener(
    "sohome-draps-change",
    actualiserBandeauVitres
);

retirerEcouteVitres = () => {

    window.removeEventListener(
        "sohome-vitres-change",
        actualiserBandeauVitres
    );

    window.removeEventListener(
        "sohome-draps-change",
        actualiserBandeauVitres
    );
};


    /* Chargement et actions */

    async function charger(
        date,
        action = "read",
        options = {}
    ) {

        if (enCours) return;

        enCours = true;

        conteneur
            .querySelectorAll("button, input, select")
            .forEach(element => {
                element.disabled = true;
            });

        let plan;
        let message = "";

        try {

            plan = await actionSemaine(
                date,
                action,
                options
            );

        } catch (error) {

            message = error.message;

            // Relire les données réelles si
            // une modification a échoué.

            if (action !== "read") {

                try {

                    plan = await actionSemaine(
                        date
                    );

                } catch (lectureError) {

                    message +=
                        " — " + lectureError.message;

                }
            }

        } finally {

            enCours = false;

        }

        if (plan) {

            afficherProgramme(plan, message);

        } else {

            conteneur.replaceChildren(

                creerElement(
                    "p",
                    "zone-message",
                    "Chargement impossible : " +
                    message
                ),

                creerBouton(
                    "Réessayer",
                    "action-button",
                    () => charger(date)
                )

            );
        }
    }


    /* Affichage du programme */

    function afficherProgramme(plan, message) {

    const date = plan.week_start;

    const programmeDejaOuvert =
        dateAffichee === date &&
        conteneur.querySelector(
            ".week-program-details"
        )?.open;

    dateAffichee = date;

    conteneur.replaceChildren();

    const semaineActuelle =
        date === lundiActuel;

    const testApercu =
        MODE_TEST_APERCU &&
        date > lundiActuel;

    const modifiable =
        semaineActuelle || testApercu;


    /* BANDEAU MA SEMAINE */

    const synthese = creerElement(
        "div",
        "week-dashboard"
    );

    const navigation = creerElement(
        "div",
        "week-dashboard-navigation"
    );

    const precedent = creerBouton(
        "‹",
        "week-dashboard-arrow",
        () => charger(
            ajouterJours(date, -7)
        )
    );

    precedent.setAttribute(
        "aria-label",
        "Semaine précédente"
    );

    const suivant = creerBouton(
        "›",
        "week-dashboard-arrow",
        () => charger(
            ajouterJours(date, 7)
        )
    );

    suivant.setAttribute(
        "aria-label",
        "Semaine suivante"
    );

    navigation.append(

        precedent,

        creerElement(
            "strong",
            "week-dashboard-title",
            "Semaine du " +
            formaterDate(date) +
            " · " +
            plan.week_type
        ),

        suivant

    );

    synthese.append(navigation);


    /* Retour discret à la semaine actuelle */

    if (!semaineActuelle) {

        synthese.append(
            creerBouton(
                "Revenir à cette semaine",
                "week-dashboard-current",
                () => charger(lundiActuel)
            )
        );
    }


    /* Création d'une ligne du tableau de bord */

    function ajouterLigne(
        symbole,
        texte,
        type,
        action,
        zone = null
    ) {

        const ligne = creerBouton(
            "",
            "week-dashboard-row",
            action
        );

        ligne.dataset.type = type;

        if (zone) {
            ligne.dataset.zone = zone;
        }

        ligne.append(

            creerElement(
                "span",
                "week-dashboard-symbol",
                symbole
            ),

            creerElement(
                "span",
                "week-dashboard-label",
                texte
            ),

            creerElement(
                "span",
                "week-dashboard-chevron",
                "›"
            )

        );

        synthese.append(ligne);
    }


    /* Zone approfondie de la semaine */

    if (plan.active) {

        ajouterLigne(

            "⌂",

            "Zone : " +
            NOMS_ZONES[plan.zone_key],

            "zone",

            () => ouvrirListeApprofondie(
                plan.zone_key
            ),

            plan.zone_key

        );
    }


    /* Vitres de la semaine */

    const nomsEtages = [
        "Rez-de-chaussée",
        "Premier étage",
        "Second étage"
    ];

    for (const vitres of plan.windows_due || []) {

        ajouterLigne(

            "▦",

            "Vitres : " +
            nomsEtages[vitres.floor] +
            " · " +
            vitres.done + "/" +
            vitres.total +
            " nettoyées",

            "vitres",

            () => ouvrirVitresPeriode(
                vitres.period
            )

        );
    }

   /* Draps de la semaine */

const draps = plan.beds_due || [];

if (draps.length > 0) {

    const aChanger = draps.filter(
        chambre => chambre.next_change
    );

    const aRenseigner = draps.filter(
        chambre => !chambre.next_change
    );

    const informations = [];

    function nomsChambres(chambres) {

        return chambres
            .map(chambre =>
                chambre.name.replace(
                    /^Chambre\s+/i,
                    ""
                )
            )
            .join(", ");
    }

    if (aChanger.length > 0) {

        informations.push(
            nomsChambres(aChanger)
        );
    }

    if (aRenseigner.length > 0) {

        informations.push(
            "Dates à renseigner : " +
            nomsChambres(aRenseigner)
        );
    }

    ajouterLigne(

        "🛏",

        "Draps : " +
        informations.join(" · "),

        "draps",

        () => ouvrirDraps()

    );
}

/* Entretien annuel du second étage */

if (plan.upstairs_due === true) {

    ajouterLigne(
        "🧹",
        "Second étage : entretien annuel",
        "upstairs",
        () => {

            const section = document.querySelector(
                ".section-upstairs"
            );

            if (!section) return;

            section.open = true;

            const carte = section.querySelector  (
                '.zone-card[data-zone="second_etage"]'
            );

            if (
                carte &&
                carte.getAttribute("aria-expanded") !== "true"
            ) {
                carte.click();
            }

            section.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        }
    );

}
       
    /* Afficher le bandeau */

    conteneur.append(synthese);

    if (message) {

        conteneur.append(
            creerElement(
                "p",
                "zone-message",
                message
            )
        );
    }


    /* Aucun programme hebdomadaire */

    if (!plan.active) return;


    /* Programme détaillé dépliable */

    const detailProgramme = creerElement(
        "details",
        "week-program-details"
    );

    detailProgramme.open =
        !!programmeDejaOuvert;

    const programme = creerElement(
        "div",
        "week-program-body"
    );

    detailProgramme.append(

        creerElement(
            "summary",
            "",
            "Mon programme hebdomadaire"
        ),

        programme

    );

    conteneur.append(detailProgramme);

        /* Information sur les aperçus */

        if (testApercu) {

            programme.append(
                creerElement(
                    "p",
                    "week-preview-message",
                    "Mode test temporaire — " +
                    "les validations sont enregistrées."
                )
            );

        } else if (!semaineActuelle) {

            programme.append(
                creerElement(
                    "p",
                    "secondary-text",
                    "Consultation du programme."
                )
            );
        }


        /* Zone approfondie */

        const bandeau = creerElement(
            "div",
            "week-zone-banner"
        );

        bandeau.dataset.zone = plan.zone_key;

        const zoneTitre = creerElement(
            "div",
            "week-zone-title"
        );

        zoneTitre.append(

            creerElement(
                "span",
                "secondary-text",
                "Zone approfondie du mercredi"
            ),

            creerElement(
                "strong",
                "",
                NOMS_ZONES[plan.zone_key]
            )

        );

        bandeau.append(zoneTitre);


        /* Permutation des zones */

        const validations =
            plan.checklist || {};

        const optionsZones =
            plan.available_zones || [];

        if (
            modifiable &&
            optionsZones.length > 1
        ) {

            const groupe = creerElement(
                "div",
                "week-zone-change"
            );

            const selection = creerElement(
                "select",
                "week-zone-select"
            );

            selection.setAttribute(
                "aria-label",
                "Modifier la zone de cette semaine"
            );

            for (const zone of optionsZones) {

                const option = creerElement(
                    "option",
                    "",
                    NOMS_ZONES[zone]
                );

                option.value = zone;

                selection.append(option);
            }

            selection.value = plan.zone_key;

            const bouton = creerBouton(
                "Permuter",
                "week-change-button",
                () => {

                    if (!window.confirm(
                        "Permuter la zone prévue avec " +
                        NOMS_ZONES[selection.value] +
                        " ?"
                    )) return;

                    charger(
                        date,
                        "zone",
                        {
                            zone: selection.value,
                            expectedZone:
                                plan.zone_key
                        }
                    );
                }
            );

            const dejaValide =
                Object.keys(validations).length > 0;

            selection.disabled = dejaValide;
            bouton.disabled = true;

            selection.addEventListener(
                "change",
                () => {

                    bouton.disabled =
                        dejaValide ||
                        selection.value ===
                            plan.zone_key;
                }
            );

            groupe.append(selection, bouton);

            bandeau.append(groupe);

            if (dejaValide) {

                bandeau.append(
                    creerElement(
                        "p",
                        "week-zone-help",
                        "Décoche les tâches avant " +
                        "de permuter la zone."
                    )
                );
            }
        }

        programme.append(bandeau);


        /* Programme des trois jours */

        const grille = creerElement(
            "div",
            "week-plan-grid"
        );

        const jours = [

            {
                numero: 1,
                titre: "Lundi",
                sousTitre: "Poussières et aspirateur"
            },

            {
                numero: 2,
                titre: "Mardi",
                sousTitre: "Nettoyage des sanitaires"
            },

            {
                numero: 3,
                titre: "Mercredi",
                sousTitre: "Entretien approfondi"
            }

        ];

        for (const jour of jours) {

            const carte = creerElement(
                "div",
                "week-day-card"
            );

            const items = plan.items.filter(
                item => item.day === jour.numero
            );

            const nombre = items.filter(
                item =>
                    Object.prototype.hasOwnProperty.call(
                        validations,
                        item.key
                    )
            ).length;

            const titre = creerElement(
                "div",
                "week-day-heading"
            );

            titre.append(

                creerElement(
                    "strong",
                    "",
                    jour.titre
                ),

                creerElement(
                    "span",
                    "week-counter",
                    nombre + " / " + items.length
                )

            );

            carte.append(

                titre,

                creerElement(
                    "p",
                    "secondary-text",
                    jour.sousTitre
                )

            );


            /* Cases à cocher */

            for (const item of items) {

                const ligne = creerElement(
                    "label",
                    "week-check-row"
                );

                const caseACocher = creerElement(
                    "input",
                    "task-checkbox"
                );

                caseACocher.type = "checkbox";

                caseACocher.checked =
                    Object.prototype.hasOwnProperty.call(
                        validations,
                        item.key
                    );

                caseACocher.disabled = !modifiable;

                caseACocher.addEventListener(
                    "change",
                    () => charger(
                        date,
                        "check",
                        {
                            item: item.key,
                            done: caseACocher.checked,
                            expectedZone:
                                plan.zone_key
                        }
                    )
                );

                ligne.append(

                    caseACocher,

                    creerElement(
                        "span",
                        "",
                        item.label
                    )

                );

                carte.append(ligne);
            }


            /* Accès aux tâches approfondies */

            if (jour.numero === 3) {

                carte.append(
                    creerBouton(
                        "Ouvrir la liste approfondie",
                        "week-deep-button",
                        () => ouvrirListeApprofondie(
                            plan.zone_key
                        )
                    )
                );
            }

            grille.append(carte);
        }

        programme.append(grille);
    }


    /* Afficher la semaine actuelle au lancement */

    conteneur.replaceChildren(
        creerElement(
            "p",
            "secondary-text",
            "Chargement de la semaine…"
        )
    );

    await charger(lundiActuel);
}
