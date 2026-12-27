import { supabase } from "./supabase-config.js?v=1";


let ouvrirRubriqueDraps = null;
let retirerEcoute = null;
let versionChargement = 0;


export function ouvrirDraps() {

    if (ouvrirRubriqueDraps) {
        ouvrirRubriqueDraps();
    }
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

function formaterDate(date) {

    if (!date) return "À renseigner";

    const [annee, mois, jour] = date.split("-");

    return `${jour}/${mois}/${annee}`;
}

function formaterFrequence(chambre) {

    const nombre = chambre.frequency_value;

    switch (chambre.frequency_unit) {

        case "days":

            return nombre === 1
                ? "Tous les jours"
                : `Tous les ${nombre} jours`;

        case "weeks":

            return nombre === 1
                ? "Toutes les semaines"
                : `Toutes les ${nombre} semaines`;

        case "months":

            return nombre === 1
                ? "Tous les mois"
                : `Tous les ${nombre} mois`;

        default:

            return "À la demande";
    }
}


/* =========================
   COMMUNICATION SUPABASE
========================= */

async function actionDraps(
    action = "read",
    options = {}
) {

    const { data, error } = await supabase.rpc(
        "sohome_bed_action_v1",
        {
            p_action: action,
            p_bed_id: options.id ?? null,
            p_date: options.date ?? null,
            p_name: options.name ?? null,
            p_frequency_value:
                options.frequencyValue ?? null,
            p_frequency_unit:
                options.frequencyUnit ?? null
        }
    );

    if (error) throw error;

    return data;
}


/* =========================
   CHARGEMENT DE MES DRAPS
========================= */

export async function chargerDraps(user) {

    const conteneur = document.getElementById(
        "beds-content"
    );

    const rubrique = conteneur.closest("details");

    const version = ++versionChargement;

    if (retirerEcoute) {

        retirerEcoute();
        retirerEcoute = null;
    }

    let enCours = false;
    let modeEdition = false;


    /* Lecture et modifications */

    async function charger(
        action = "read",
        options = {}
    ) {

        if (enCours) return;

        enCours = true;

        conteneur
            .querySelectorAll("button,input,select")
            .forEach(element => {
                element.disabled = true;
            });

        let donnees;
        let message = "";

        try {

            donnees = await actionDraps(
                action,
                options
            );

        } catch (error) {

            message = error.message;

            if (action !== "read") {

                try {

                    donnees = await actionDraps();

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
                    new CustomEvent(
                        "sohome-draps-change"
                    )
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
                    () => charger()
                )

            );
        }
    }


    /* Affichage principal */

    function afficher(donnees, message = "") {

        conteneur.replaceChildren();

        const barre = creerElement(
            "div",
            "zone-edit-toolbar"
        );

        barre.append(
            creerBouton(
                modeEdition
                    ? "Terminer"
                    : "✎ Modifier mes chambres",
                "zone-edit-button",
                () => {

                    modeEdition = !modeEdition;

                    afficher(donnees);
                }
            )
        );

        conteneur.append(barre);

        if (message) {

            conteneur.append(
                creerElement(
                    "p",
                    "zone-message",
                    message
                )
            );
        }

        if (modeEdition) {

            afficherEdition(donnees);

            return;
        }

        const grille = creerElement(
            "div",
            "bed-grid"
        );

        for (const chambre of donnees.beds) {

            grille.append(
                creerCarte(
                    chambre,
                    donnees.today
                )
            );
        }

        if (donnees.beds.length === 0) {

            grille.append(
                creerElement(
                    "p",
                    "secondary-text",
                    "Aucune chambre enregistrée."
                )
            );
        }

        conteneur.append(grille);
    }


    /* Carte individuelle */

    function creerCarte(chambre, aujourdHui) {

        const carte = creerElement(
            "div",
            "bed-card"
        );

        const entete = creerElement(
            "div",
            "bed-card-header"
        );

        const titre = creerElement(
            "div",
            "bed-card-title"
        );

        titre.append(

            creerElement(
                "strong",
                "",
                chambre.name
            ),

            creerElement(
                "span",
                "secondary-text",
                formaterFrequence(chambre)
            )

        );

        entete.append(

            creerElement(
                "span",
                "bed-symbol",
                "🛏"
            ),

            titre

        );

        carte.append(entete);


        /* Informations sur les dates */

        function ajouterDate(label, valeur) {

            const ligne = creerElement(
                "div",
                "bed-date-row"
            );

            ligne.append(

                creerElement(
                    "span",
                    "",
                    label
                ),

                creerElement(
                    "strong",
                    "",
                    valeur
                )

            );

            carte.append(ligne);
        }

        ajouterDate(

            "Dernier changement",

            formaterDate(
                chambre.last_changed
            )

        );

        ajouterDate(

            "Prochain changement",

            chambre.frequency_unit

                ? (
                    chambre.next_change
                        ? formaterDate(
                            chambre.next_change
                        )
                        : "—"
                )

                : "À la demande"

        );


        /* Indication d'échéance */

        if (
            chambre.next_change &&
            chambre.next_change <= aujourdHui
        ) {

            carte.append(
                creerElement(
                    "span",
                    "bed-due",
                    "Draps à changer"
                )
            );
        }


        /* Bouton de validation */

        const dejaChange =
            chambre.last_changed === aujourdHui;

        const bouton = creerBouton(

            dejaChange
                ? "✓ Draps changés aujourd’hui"
                : "Draps changés aujourd’hui",

            "action-button bed-change-button",

            () => charger(
                "record",
                {
                    id: chambre.id
                }
            )

        );

        bouton.disabled = dejaChange;

        carte.append(bouton);


        /* Saisie manuelle d'une date */

        const formulaire = creerElement(
            "form",
            "bed-date-form"
        );

        formulaire.hidden = true;

        const date = creerElement(
            "input",
            "task-edit-input"
        );

        date.type = "date";
        date.required = true;
        date.max = aujourdHui;
        date.value =
            chambre.last_changed || aujourdHui;

        date.setAttribute(
            "aria-label",
            "Date du changement de draps"
        );

        const enregistrer = creerElement(
            "button",
            "action-button",
            "Valider"
        );

        enregistrer.type = "submit";

        formulaire.append(
            date,
            enregistrer
        );

        formulaire.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                charger(
                    "record",
                    {
                        id: chambre.id,
                        date: date.value
                    }
                );
            }
        );

        carte.append(

            creerBouton(
                "Renseigner une autre date",
                "bed-secondary-button",

                () => {

                    formulaire.hidden =
                        !formulaire.hidden;
                }
            ),

            formulaire

        );


        /* Annuler le dernier changement */

        if (chambre.last_changed) {

            carte.append(
                creerBouton(

                    "Annuler le dernier changement",

                    "bed-secondary-button",

                    () => {

                        if (!window.confirm(
                            "Annuler le changement du " +
                            formaterDate(
                                chambre.last_changed
                            ) + " ?"
                        )) return;

                        charger(
                            "undo",
                            {
                                id: chambre.id,
                                date: chambre.last_changed
                            }
                        );
                    }

                )
            );
        }

        return carte;
    }


    /* Mode personnalisation */

    function afficherEdition(donnees) {

        conteneur.append(
            creerBouton(
                "+ Ajouter une chambre",
                "action-button",
                () => afficherFormulaire(donnees)
            )
        );

        for (const chambre of donnees.beds) {

            const ligne = creerElement(
                "div",
                "window-editor-row"
            );

            const infos = creerElement(
                "div",
                "window-editor-info"
            );

            infos.append(

                creerElement(
                    "strong",
                    "",
                    chambre.name
                ),

                creerElement(
                    "span",
                    "secondary-text",
                    formaterFrequence(chambre)
                )

            );

            ligne.append(

                infos,

                creerBouton(
                    "✎",
                    "task-tool-button",
                    () => afficherFormulaire(
                        donnees,
                        chambre
                    )
                ),

                creerBouton(
                    "×",
                    "task-tool-button task-remove-button",
                    () => {

                        if (!window.confirm(
                            "Retirer cette chambre ? " +
                            "Son historique sera conservé."
                        )) return;

                        charger(
                            "archive",
                            { id: chambre.id }
                        );
                    }
                )

            );

            conteneur.append(ligne);
        }
    }


    /* Ajouter ou modifier une chambre */

    function afficherFormulaire(
        donnees,
        chambre = null
    ) {

        conteneur.replaceChildren();

        conteneur.append(
            creerElement(
                "h3",
                "",
                chambre
                    ? "Modifier la chambre"
                    : "Ajouter une chambre"
            )
        );

        const formulaire = creerElement(
            "form",
            "bed-edit-form"
        );

        const nom = creerElement(
            "input",
            "task-edit-input"
        );

        nom.type = "text";
        nom.required = true;
        nom.placeholder = "Nom de la chambre";
        nom.value = chambre?.name || "";


        /* Fréquence */

        const unite = creerElement(
            "select",
            "task-edit-input"
        );

        [

            ["none", "À la demande"],
            ["days", "Tous les X jours"],
            ["weeks", "Toutes les X semaines"],
            ["months", "Tous les X mois"]

        ].forEach(([valeur, texte]) => {

            const option = creerElement(
                "option",
                "",
                texte
            );

            option.value = valeur;

            unite.append(option);
        });

        unite.value =
            chambre?.frequency_unit || "none";

        const nombre = creerElement(
            "input",
            "task-edit-input"
        );

        nombre.type = "number";
        nombre.min = 1;
        nombre.step = 1;

        nombre.value =
            chambre?.frequency_value || 1;

        nombre.setAttribute(
            "aria-label",
            "Intervalle de changement"
        );

        function adapterFrequence() {

            const libre =
                unite.value === "none";

            nombre.hidden = libre;
            nombre.disabled = libre;
            nombre.required = !libre;
        }

        unite.addEventListener(
            "change",
            adapterFrequence
        );

        adapterFrequence();

        formulaire.append(

            creerElement(
                "span",
                "",
                "Nom de la chambre"
            ),

            nom,

            creerElement(
                "span",
                "",
                "Fréquence de changement"
            ),

            unite,

            nombre

        );


        /* Boutons du formulaire */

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

                const libre =
                    unite.value === "none";

                charger(

                    chambre ? "edit" : "add",

                    {
                        id: chambre?.id ?? null,
                        name: titre,

                        frequencyValue: libre
                            ? null
                            : Number(nombre.value),

                        frequencyUnit: libre
                            ? null
                            : unite.value
                    }

                );
            }
        );

        conteneur.append(formulaire);
    }


    /* Ouverture depuis Ma semaine */

    ouvrirRubriqueDraps = () => {

        if (retirerEcoute) {

            retirerEcoute();
            retirerEcoute = null;
        }

        modeEdition = false;

        rubrique.open = true;

        charger();

        rubrique.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    };


    /* Chargement différé */

    conteneur.replaceChildren(
        creerElement(
            "p",
            "secondary-text",
            "Ouvre la rubrique pour voir tes chambres."
        )
    );

    if (rubrique.open) {

        await charger();

    } else {

        function lorsOuverture() {

            if (!rubrique.open) return;

            rubrique.removeEventListener(
                "toggle",
                lorsOuverture
            );

            retirerEcoute = null;

            charger();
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
