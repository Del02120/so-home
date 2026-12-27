import { supabase } from "./supabase-config.js?v=1";


/* =========================
   MODE TEST TEMPORAIRE
========================= */

const MODE_TEST_VITRES = false;

const ETAGES = [
    "Rez-de-chaussée",
    "Premier étage",
    "Second étage"
];

const MOIS = [
    "Janvier", "Février", "Mars",
    "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre",
    "Octobre", "Novembre", "Décembre"
];

let versionChargement = 0;
let retirerEcoute = null;
let ouvrirPeriodeVitres = null;

export function ouvrirVitresPeriode(periode) {

    if (ouvrirPeriodeVitres) {
        ouvrirPeriodeVitres(periode);
    }
}


/* =========================
   OUTILS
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

function obtenirMois() {

    const parties = new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        year: "numeric",
        month: "2-digit"
    }).formatToParts(new Date());

    const valeurs = Object.fromEntries(
        parties.map(p => [p.type, p.value])
    );

    return valeurs.year + "-" + valeurs.month;
}

function ajouterMois(periode, nombre) {

    const [annee, mois] =
        periode.split("-").map(Number);

    const date = new Date(Date.UTC(
        annee,
        mois - 1 + nombre,
        1
    ));

    return date.toISOString().slice(0, 7);
}

function formaterMois(periode) {

    const [annee, mois] =
        periode.split("-").map(Number);

    return MOIS[mois - 1] + " " + annee;
}

function formaterDate(date) {

    if (!date) return "";

    const [annee, mois, jour] = date.split("-");

    return jour + "/" + mois + "/" + annee;
}


/* =========================
   COMMUNICATION SUPABASE
========================= */

async function actionVitres(
    periode,
    action = "read",
    options = {}
) {

    const { data, error } = await supabase.rpc(
        "sohome_window_action_v1",
        {
            p_period: periode,
            p_action: action,
            p_window_id: options.id ?? null,
            p_done: options.done ?? null,
            p_floor: options.floor ?? null,
            p_name: options.name ?? null,
            p_schedule: options.schedule ?? null
        }
    );

    if (error) throw error;

    return data;
}


/* =========================
   CHARGEMENT DE LA RUBRIQUE
========================= */

export async function chargerVitres(user) {

    const conteneur = document.getElementById(
        "windows-content"
    );

    const rubrique = conteneur.closest("details");

    const version = ++versionChargement;

    if (retirerEcoute) {
        retirerEcoute();
        retirerEcoute = null;
    }

    const moisActuel = obtenirMois();

    let enCours = false;
    let modeEdition = false;


    /* Lecture et actions */

    async function charger(
        periode,
        action = "read",
        options = {}
    ) {

        if (enCours) return;

        enCours = true;

        conteneur
            .querySelectorAll("input, button, select")
            .forEach(element => {
                element.disabled = true;
            });

        let donnees;
        let message = "";

        try {

            donnees = await actionVitres(
                periode,
                action,
                options
            );

        } catch (error) {

            message = error.message;

            if (action !== "read") {

                try {

                    donnees = await actionVitres(
                        periode
                    );

                } catch (lectureError) {

                    message +=
                        " — " + lectureError.message;

                }
            }

        } finally {

            enCours = false;

        }

        if (
            version !== versionChargement ||
            document.getElementById("app").hidden
        ) return;

        if (donnees) {

    afficher(donnees, message);

    if (action !== "read") {

        window.dispatchEvent(
            new CustomEvent("sohome-vitres-change")
        );
    }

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
                    () => charger(periode)
                )

            );
        }
    }


    /* Affichage principal */

    function afficher(donnees, message = "") {

        conteneur.replaceChildren();

        const periode = donnees.period;

        const vitres = donnees.windows;

        const testApercu =
            MODE_TEST_VITRES &&
            periode > moisActuel;

        const modifiable =
            periode >= "2027-01" &&
            (
                periode === moisActuel ||
                testApercu
            );


        /* Navigation mensuelle */

        const navigation = creerElement(
            "div",
            "week-navigation"
        );

        const precedent = creerBouton(
            "‹",
            "week-nav-button",
            () => charger(
                ajouterMois(periode, -1)
            )
        );

        precedent.setAttribute(
            "aria-label",
            "Mois précédent"
        );

        const suivant = creerBouton(
            "›",
            "week-nav-button",
            () => charger(
                ajouterMois(periode, 1)
            )
        );

        suivant.setAttribute(
            "aria-label",
            "Mois suivant"
        );

        navigation.append(

            precedent,

            creerElement(
                "strong",
                "window-month-title",
                formaterMois(periode)
            ),

            suivant

        );

        conteneur.append(navigation);

        if (periode !== moisActuel) {

            conteneur.append(
                creerBouton(
                    "Revenir à ce mois",
                    "week-current-button",
                    () => charger(moisActuel)
                )
            );
        }

        if (message) {

            conteneur.append(
                creerElement(
                    "p",
                    "zone-message",
                    message
                )
            );
        }


        /* Bouton de personnalisation */

        const barre = creerElement(
            "div",
            "zone-edit-toolbar"
        );

        barre.append(
            creerBouton(
                modeEdition
                    ? "Terminer"
                    : "✎ Modifier mes vitres",
                "zone-edit-button",
                () => {

                    modeEdition = !modeEdition;

                    afficher(donnees);

                }
            )
        );

        conteneur.append(barre);

        if (modeEdition) {

            afficherEdition(donnees);

            return;
        }


        /* Compteur mensuel */

        const programmees = vitres.filter(
            vitre => vitre.slot !== null
        );

        const nettoyees = programmees.filter(
            vitre => vitre.checked
        );

        const resume = creerElement(
            "div",
            "window-month-summary"
        );

        resume.append(

            creerElement(
                "strong",
                "",
                nettoyees.length + " / " +
                programmees.length +
                " vitres nettoyées ce mois"
            ),

            creerElement(
                "span",
                "secondary-text",
                vitres.length +
                " vitres à entretenir au total"
            )

        );

        const progression = creerElement(
            "div",
            "progress-track"
        );

        const remplissage = creerElement(
            "div",
            "progress-bar"
        );

        remplissage.style.width =
            (
                programmees.length
                    ? nettoyees.length /
                      programmees.length * 100
                    : 0
            ) + "%";

        progression.append(remplissage);

        resume.append(progression);

        conteneur.append(resume);


        /* Informations sur la période */

        if (programmees.length === 0) {

            conteneur.append(
                creerElement(
                    "p",
                    "secondary-text",
                    "Aucune vitre programmée ce mois."
                )
            );
        }

        if (periode < "2027-03") {

            conteneur.append(
                creerBouton(
                    "Voir la première période : mars 2027",
                    "action-button",
                    () => charger("2027-03")
                )
            );
        }

        if (testApercu) {

            conteneur.append(
                creerElement(
                    "p",
                    "week-preview-message",
                    "Mode test temporaire — " +
                    "les validations sont enregistrées."
                )
            );

        } else if (periode !== moisActuel) {

            conteneur.append(
                creerElement(
                    "p",
                    "secondary-text",
                    "Consultation de la période."
                )
            );
        }


        /* Affichage par étage */

        for (let etage = 0; etage < 3; etage++) {

            const vitresEtage = vitres.filter(
                vitre => vitre.floor === etage
            );

            const prevues = vitresEtage.filter(
                vitre => vitre.slot !== null
            );

            const faites = prevues.filter(
                vitre => vitre.checked
            );

            const section = creerElement(
                "details",
                "window-floor"
            );

            section.dataset.floor = etage;

            section.open = prevues.length > 0;

            const titre = creerElement(
                "summary",
                "window-floor-title"
            );

            titre.append(

                creerElement(
                    "span",
                    "",
                    ETAGES[etage]
                ),

                creerElement(
                    "span",
                    "window-floor-count",
                    vitresEtage.length + " vitres"
                )

            );

            section.append(titre);

            const corps = creerElement(
                "div",
                "window-floor-content"
            );

            if (prevues.length > 0) {

                corps.append(
                    creerElement(
                        "p",
                        "secondary-text",
                        faites.length + " / " +
                        prevues.length +
                        " nettoyées cette période"
                    )
                );
            }


            /* Les deux groupes Maison */

            for (let groupe = 1; groupe <= 2; groupe++) {

                const liste = vitresEtage.filter(
                    vitre => vitre.slot === groupe
                );

                if (liste.length === 0) continue;

                const dateSemaine =
                    donnees.weeks[groupe - 1];

                const nomGroupe = groupe === 1
                    ? "Première semaine Maison"
                    : "Deuxième semaine Maison";

                corps.append(

                    creerElement(
                        "h4",
                        "window-group-title",
                        nomGroupe
                    ),

                    creerElement(
                        "p",
                        "secondary-text",
                        dateSemaine
                            ? "Du " +
                              formaterDate(dateSemaine)
                            : "Semaine à organiser"
                    ),

                    creerGrille(
                        liste,
                        periode,
                        modifiable
                    )

                );
            }


            /* Vitres hors programme */

            const autres = vitresEtage.filter(
                vitre => vitre.slot === null
            );

            if (autres.length > 0) {

                if (prevues.length > 0) {

                    corps.append(
                        creerElement(
                            "h4",
                            "window-group-title",
                            "Autres vitres"
                        )
                    );
                }

                corps.append(
                    creerGrille(
                        autres,
                        periode,
                        modifiable
                    )
                );
            }

            section.append(corps);

            conteneur.append(section);
        }
    }


    /* Petites fenêtres cliquables */

    function creerGrille(
        vitres,
        periode,
        modifiable
    ) {

        const grille = creerElement(
            "div",
            "window-grid"
        );

        for (const vitre of vitres) {

            const bouton = creerBouton(
                "",
                "window-card",
                () => charger(
                    periode,
                    "check",
                    {
                        id: vitre.id,
                        done: !vitre.checked
                    }
                )
            );

            if (vitre.checked) {
                bouton.classList.add("window-done");
            }

            if (vitre.slot === null) {
                bouton.classList.add(
                    "window-unscheduled"
                );
            }

            bouton.disabled =
                !modifiable ||
                (
                    vitre.slot === null &&
                    !vitre.checked
                );

            bouton.setAttribute(
                "aria-pressed",
                String(vitre.checked)
            );

            bouton.title = vitre.last_cleaned
                ? "Dernier nettoyage : " +
                  formaterDate(vitre.last_cleaned)
                : "Aucun nettoyage enregistré";

            bouton.append(

                creerElement(
                    "span",
                    "window-picture"
                ),

                creerElement(
                    "span",
                    "window-name",
                    vitre.name
                ),

                creerElement(
                    "span",
                    "window-date",
                    vitre.last_cleaned
                        ? formaterDate(
                            vitre.last_cleaned
                        )
                        : "—"
                )

            );

            grille.append(bouton);
        }

        return grille;
    }


    /* Mode personnalisation */

    function afficherEdition(donnees) {

        conteneur.append(
            creerBouton(
                "+ Ajouter une vitre",
                "action-button",
                () => afficherFormulaire(donnees)
            )
        );

        for (let etage = 0; etage < 3; etage++) {

            conteneur.append(
                creerElement(
                    "h4",
                    "window-group-title",
                    ETAGES[etage]
                )
            );

            const vitres = donnees.windows.filter(
                vitre => vitre.floor === etage
            );

            for (const vitre of vitres) {

                const ligne = creerElement(
                    "div",
                    "window-editor-row"
                );

                const infos = creerElement(
                    "div",
                    "window-editor-info"
                );

                const calendrier = vitre.schedule
                    .map(p =>
                        MOIS[p.month - 1] +
                        " · G" + p.slot
                    )
                    .join(" / ");

                infos.append(

                    creerElement(
                        "strong",
                        "",
                        vitre.name
                    ),

                    creerElement(
                        "span",
                        "secondary-text",
                        calendrier
                    )

                );

                ligne.append(

                    infos,

                    creerBouton(
                        "✎",
                        "task-tool-button",
                        () => afficherFormulaire(
                            donnees,
                            vitre
                        )
                    ),

                    creerBouton(
                        "×",
                        "task-tool-button task-remove-button",
                        () => {

                            if (!window.confirm(
                                "Retirer cette vitre ? " +
                                "Son historique sera conservé."
                            )) return;

                            charger(
                                donnees.period,
                                "archive",
                                { id: vitre.id }
                            );
                        }
                    )

                );

                conteneur.append(ligne);
            }
        }
    }


    /* Formulaire d'ajout ou de modification */

    function afficherFormulaire(
        donnees,
        vitre = null
    ) {

        conteneur.replaceChildren();

        conteneur.append(
            creerElement(
                "h3",
                "",
                vitre
                    ? "Modifier la vitre"
                    : "Ajouter une vitre"
            )
        );

        const formulaire = creerElement(
            "form",
            "window-edit-form"
        );

        const nom = creerElement(
            "input",
            "task-edit-input"
        );

        nom.type = "text";
        nom.required = true;
        nom.placeholder = "Nom de la vitre";
        nom.value = vitre?.name || "";


        /* Choix de l'étage */

        const etage = creerElement(
            "select",
            "task-edit-input"
        );

        ETAGES.forEach((nomEtage, index) => {

            const option = creerElement(
                "option",
                "",
                nomEtage
            );

            option.value = index;

            etage.append(option);
        });

        etage.value = vitre?.floor ?? 0;

        formulaire.append(

            creerElement(
                "span",
                "",
                "Nom de la vitre"
            ),

            nom,

            creerElement(
                "span",
                "",
                "Étage"
            ),

            etage,

            creerElement(
                "h4",
                "window-group-title",
                "Périodes de nettoyage"
            )

        );


        /* Choix des mois et groupes */

        const calendrier = creerElement(
            "div",
            "window-schedule-grid"
        );

        const selections = [];

        MOIS.forEach((mois, index) => {

            const ligne = creerElement(
                "label",
                "window-schedule-row"
            );

            const selection = creerElement(
                "select",
                "window-schedule-select"
            );

            [
                ["0", "Non prévu"],
                ["1", "Groupe 1"],
                ["2", "Groupe 2"]

            ].forEach(([valeur, texte]) => {

                const option = creerElement(
                    "option",
                    "",
                    texte
                );

                option.value = valeur;

                selection.append(option);
            });

            const existant = vitre?.schedule.find(
                p => p.month === index + 1
            );

            selection.value =
                existant?.slot ?? 0;

            selections.push(selection);

            ligne.append(

                creerElement(
                    "span",
                    "",
                    mois
                ),

                selection

            );

            calendrier.append(ligne);
        });

        formulaire.append(calendrier);


        /* Validation du formulaire */

        const boutons = creerElement(
            "div",
            "window-form-actions"
        );

        const enregistrer = creerElement(
            "button",
            "action-button",
            "Enregistrer"
        );

        enregistrer.type = "submit";

        boutons.append(

            creerBouton(
                "Annuler",
                "zone-edit-button",
                () => afficher(donnees)
            ),

            enregistrer

        );

        formulaire.append(boutons);

        formulaire.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                const titre = nom.value.trim();

                if (!titre) return;

                const planning = selections
                    .map((selection, index) => ({
                        month: index + 1,
                        slot: Number(selection.value)
                    }))
                    .filter(p => p.slot !== 0);

                if (planning.length === 0) {

                    window.alert(
                        "Choisis au moins une période."
                    );

                    return;
                }

                charger(

                    donnees.period,

                    vitre ? "edit" : "add",

                    {
                        id: vitre?.id ?? null,
                        floor: Number(etage.value),
                        name: titre,
                        schedule: planning
                    }

                );
            }
        );

        conteneur.append(formulaire);
    }

   /* Ouverture depuis Ma semaine */

ouvrirPeriodeVitres = periode => {

    if (retirerEcoute) {

        retirerEcoute();
        retirerEcoute = null;
    }

    modeEdition = false;

    rubrique.open = true;

    charger(periode);

    rubrique.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
};

    /* Chargement différé si la rubrique est fermée */

    conteneur.replaceChildren(
        creerElement(
            "p",
            "secondary-text",
            "Ouvre la rubrique pour voir tes vitres."
        )
    );

    if (rubrique.open) {

        await charger(moisActuel);

    } else {

        function lorsOuverture() {

            if (!rubrique.open) return;

            rubrique.removeEventListener(
                "toggle",
                lorsOuverture
            );

            retirerEcoute = null;

            charger(moisActuel);
        }

        rubrique.addEventListener(
            "toggle",
            lorsOuverture
        );

        retirerEcoute = () =>
            rubrique.removeEventListener(
                "toggle",
                lorsOuverture
            );
    }
}
