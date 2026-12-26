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

function creerBouton(texte, classe, label) {

    const bouton = creerElement(
        "button",
        classe,
        texte
    );

    bouton.type = "button";

    if (label) {
        bouton.title = label;
        bouton.setAttribute("aria-label", label);
    }

    return bouton;
}


/* =========================
   LECTURE DES TÂCHES
========================= */

export async function chargerTaches(
    user,
    zoneKey
) {

    const { data, error } = await supabase
        .from("sohome_tasks")
        .select(
            "id,zone_key,title,display_order"
        )
        .eq("user_id", user.id)
        .eq("zone_key", zoneKey)
        .eq("is_archived", false)
        .order("display_order")
        .order("id");

    if (error) throw error;

    return data;
}


/* =========================
   MODIFICATIONS SUPABASE
========================= */

async function actionTache(
    zoneKey,
    action,
    taskId = null,
    titre = null
) {

    const { data, error } = await supabase.rpc(
        "sohome_apply_task_action_v1",
        {
            p_zone: zoneKey,
            p_action: action,
            p_task_id: taskId,
            p_title: titre
        }
    );

    if (error) throw error;

    return data;
}


/* =========================
   MODE MODIFICATION
========================= */

export function afficherEditionTaches({
    conteneur,
    zoneKey,
    taches,
    executer,
    terminer
}) {

    const edition = creerElement(
        "div",
        "task-editor"
    );


    /* En-tête */

    const entete = creerElement(
        "div",
        "task-editor-header"
    );

    const boutonTerminer = creerBouton(
        "Terminer",
        "action-button",
        "Terminer la modification"
    );

    boutonTerminer.addEventListener(
        "click",
        terminer
    );

    entete.append(

        creerElement(
            "h4",
            "task-group-title",
            "Modifier ma liste"
        ),

        boutonTerminer

    );

    edition.append(entete);


    /* Ajouter une tâche */

    const formulaire = creerElement(
        "form",
        "task-add-form"
    );

    const champ = creerElement(
        "input",
        "task-edit-input"
    );

    champ.type = "text";
    champ.placeholder = "Nouvelle tâche";
    champ.required = true;

    champ.setAttribute(
        "aria-label",
        "Nom de la nouvelle tâche"
    );

    const boutonAjouter = creerElement(
        "button",
        "action-button",
        "Ajouter"
    );

    boutonAjouter.type = "submit";

    formulaire.append(
        champ,
        boutonAjouter
    );

    formulaire.addEventListener(
        "submit",
        event => {

            event.preventDefault();

            const titre = champ.value.trim();

            if (!titre) return;

            executer(
                () => actionTache(
                    zoneKey,
                    "add",
                    null,
                    titre
                )
            );
        }
    );

    edition.append(formulaire);


    /* Liste personnalisable */

    const liste = creerElement(
        "ul",
        "task-edit-list"
    );

    taches.forEach((tache, index) => {

        const ligne = creerElement(
            "li",
            "task-edit-row"
        );


        /* Affichage habituel de la ligne */

        function afficherLigne() {

            ligne.replaceChildren();

            const titre = creerElement(
                "span",
                "task-edit-title",
                tache.title
            );

            const actions = creerElement(
                "div",
                "task-edit-actions"
            );

            const monter = creerBouton(
                "↑",
                "task-tool-button",
                "Monter la tâche"
            );

            const descendre = creerBouton(
                "↓",
                "task-tool-button",
                "Descendre la tâche"
            );

            const renommer = creerBouton(
                "✎",
                "task-tool-button",
                "Renommer la tâche"
            );

            const retirer = creerBouton(
                "×",
                "task-tool-button task-remove-button",
                "Retirer la tâche"
            );

            monter.disabled = index === 0;

            descendre.disabled =
                index === taches.length - 1;


            monter.addEventListener(
                "click",
                () => executer(
                    () => actionTache(
                        zoneKey,
                        "up",
                        tache.id
                    )
                )
            );

            descendre.addEventListener(
                "click",
                () => executer(
                    () => actionTache(
                        zoneKey,
                        "down",
                        tache.id
                    )
                )
            );

            renommer.addEventListener(
                "click",
                afficherRenommage
            );

            retirer.addEventListener(
                "click",
                () => {

                    const confirmation = window.confirm(
                        "Retirer la tâche « " +
                        tache.title +
                        " » ? Son historique sera conservé."
                    );

                    if (!confirmation) return;

                    executer(
                        () => actionTache(
                            zoneKey,
                            "archive",
                            tache.id
                        )
                    );
                }
            );

            actions.append(
                monter,
                descendre,
                renommer,
                retirer
            );

            ligne.append(titre, actions);
        }


        /* Renommer une tâche */

        function afficherRenommage() {

            ligne.replaceChildren();

            const formulaire = creerElement(
                "form",
                "task-rename-form"
            );

            const champ = creerElement(
                "input",
                "task-edit-input"
            );

            champ.type = "text";
            champ.required = true;
            champ.value = tache.title;

            champ.setAttribute(
                "aria-label",
                "Nouveau nom de la tâche"
            );

            const valider = creerElement(
                "button",
                "action-button",
                "OK"
            );

            valider.type = "submit";

            const annuler = creerBouton(
                "Annuler",
                "task-tool-button"
            );

            annuler.addEventListener(
                "click",
                afficherLigne
            );

            formulaire.addEventListener(
                "submit",
                event => {

                    event.preventDefault();

                    const titre = champ.value.trim();

                    if (!titre) return;

                    executer(
                        () => actionTache(
                            zoneKey,
                            "rename",
                            tache.id,
                            titre
                        )
                    );
                }
            );

            formulaire.append(
                champ,
                valider,
                annuler
            );

            ligne.append(formulaire);

            champ.focus();
            champ.select();
        }

        afficherLigne();

        liste.append(ligne);
    });

    edition.append(liste);

    conteneur.append(edition);
}
