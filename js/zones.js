import { supabase } from "./supabase-config.js?v=1";

import {
    chargerCycle,
    modifierValidation,
    nouveauCycle,
    formaterDate
} from "./cycles.js?v=2";

import {
    chargerTaches,
    afficherEditionTaches
} from "./taches.js?v=1";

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
   PROGRESSION DES CARTES
========================= */

function actualiserCarte(carte, taches, validations) {

    const total = taches.length;

    const nombre = taches.filter(
        tache => validations.has(tache.id)
    ).length;

    carte.querySelector(".zone-info").textContent =
        nombre + " / " + total + " tâches";

    const pourcentage = total
        ? nombre / total * 100
        : 0;

    carte.querySelector(".progress-bar").style.width =
        pourcentage + "%";
}


/* =========================
   AFFICHAGE D'UN GROUPE
========================= */

function afficherGroupe(
    user,
    zones,
    taches,
    validationsInitiales,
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

    let version = 0;
    let enCours = false;


    /* Fermeture de la liste */

    function fermerPanneau() {

        version++;

        panneau.hidden = true;
        panneau.replaceChildren();

        boutons.forEach(bouton => {
            bouton.setAttribute(
                "aria-expanded",
                "false"
            );
        });
    }


    /* Création d'une ligne de tâche */

    function creerLigne(tache, validation, action) {

        const ligne = creerElement(
            "li",
            "zone-task-row"
        );

        ligne.dataset.taskId = tache.id;

        if (validation) {
            ligne.classList.add("task-done");
        }

        const label = creerElement(
            "label",
            "task-label"
        );

        const caseACocher = creerElement(
            "input",
            "task-checkbox"
        );

        caseACocher.type = "checkbox";
        caseACocher.checked = !!validation;

        const texteTache = creerElement(
    "span",
    "task-text"
);

texteTache.append(

    creerElement(
        "span",
        "task-title",
        tache.title
    )

);


const derniereDate =
    tache.derniere_realisation ||
    validation?.completed_on ||
    null;


if (derniereDate) {

    texteTache.append(

        creerElement(
            "span",
            "task-last-date",
            "Dernière réalisation : " +
            formaterDate(derniereDate)
        )

    );
}


label.append(
    caseACocher,
    texteTache
);

ligne.append(label);

        caseACocher.addEventListener(
            "change",
            () => action(
                tache.id,
                caseACocher.checked
            )
        );

        return ligne;
    }


   /* Chargement de la zone sélectionnée */

async function ouvrirZone(
    zone,
    carte,
    tachesZone,
    versionZone,
    message = "",
    edition = false
) {

    panneau.dataset.zone = zone.zone_key;
    panneau.hidden = false;

    panneau.replaceChildren(
        creerElement(
            "p",
            "secondary-text",
            "Chargement de la zone…"
        )
    );

    try {

        const [etat, tachesActualisees] =
            await Promise.all([

                chargerCycle(
                    user,
                    zone.zone_key
                ),

                chargerTaches(
                    user,
                    zone.zone_key
                )

            ]);

        const {
    cycle,
    validations,
    dernieresRealisations
} = etat;

tachesActualisees.forEach(tache => {

    tache.derniere_realisation =
        dernieresRealisations.get(tache.id) || null;

});

        if (versionZone !== version) return;

        actualiserCarte(
            carte,
            tachesActualisees,
            validations
        );

        afficherCycle(
            zone,
            carte,
            tachesActualisees,
            cycle,
            validations,
            versionZone,
            message,
            edition
        );

    } catch (error) {

        if (versionZone !== version) return;

        panneau.replaceChildren(
            creerElement(
                "p",
                "zone-message",
                "Chargement impossible : " +
                error.message
            )
        );

        const reessayer = creerElement(
            "button",
            "action-button",
            "Réessayer"
        );

        reessayer.type = "button";

        reessayer.addEventListener(
            "click",
            () => ouvrirZone(
                zone,
                carte,
                tachesZone,
                versionZone,
                message,
                edition
            )
        );

        panneau.append(reessayer);

    }
}
    /* Affichage du cycle */

    function afficherCycle(
    zone,
    carte,
    tachesZone,
    cycle,
    validations,
    versionZone,
    message,
    edition = false
) {

        panneau.replaceChildren();

        const restantes = tachesZone.filter(
            tache => !validations.has(tache.id)
        );

        const effectuees = tachesZone.filter(
            tache => validations.has(tache.id)
        );

        panneau.append(

            creerElement(
                "h3",
                "zone-detail-title",
                zone.name
            ),

            creerElement(
                "p",
                "cycle-info",
                "Cycle n°" + cycle.cycle_number +
                " · " + effectuees.length +
                " / " + tachesZone.length +
                " tâches"
            )

        );

        if (message) {

            panneau.append(
                creerElement(
                    "p",
                    "zone-message",
                    message
                )
            );
        }


        /* Exécution sécurisée d'une action */

        async function executerAction(
    action,
    editionApres = false
) {

            if (enCours) return;

            enCours = true;

            boutons.forEach(bouton => {
                bouton.disabled = true;
            });

            panneau
                .querySelectorAll("input, button")
                .forEach(element => {
                    element.disabled = true;
                });

            let messageAction = "";

            try {

                await action();

            } catch (error) {

                messageAction =
                    "Action non confirmée : " +
                    error.message;

            }

            try {

                // Relire les données réelles après
                // chaque action, même en cas d'erreur.

                await ouvrirZone(
    zone,
    carte,
    tachesZone,
    versionZone,
    messageAction,
    editionApres
);

            } finally {

                enCours = false;

                boutons.forEach(bouton => {
                    bouton.disabled = false;
                });

            }
        }

/* Mode modification des tâches */

if (edition) {

    afficherEditionTaches({

        conteneur: panneau,

        zoneKey: zone.zone_key,

        taches: tachesZone,

        executer: action =>
            executerAction(action, true),

        terminer: () => afficherCycle(
            zone,
            carte,
            tachesZone,
            cycle,
            validations,
            versionZone,
            "",
            false
        )

    });

    return;
}


/* Bouton Modifier la liste */

const ligneModifier = creerElement(
    "div",
    "zone-edit-toolbar"
);

const boutonModifier = creerElement(
    "button",
    "zone-edit-button",
    "✎ Modifier la liste"
);

boutonModifier.type = "button";

boutonModifier.addEventListener(
    "click",
    () => afficherCycle(
        zone,
        carte,
        tachesZone,
        cycle,
        validations,
        versionZone,
        "",
        true
    )
);

ligneModifier.append(boutonModifier);

panneau.append(ligneModifier);
        
        /* Validation d'une tâche */

        function changerValidation(taskId, done) {

            return executerAction(
                () => modifierValidation(
                    zone.zone_key,
                    cycle.id,
                    taskId,
                    done
                )
            );
        }


        /* Tâches restant à effectuer */

        panneau.append(
            creerElement(
                "h4",
                "task-group-title",
                "À effectuer en priorité"
            )
        );

        const listeRestantes = creerElement(
            "ul",
            "zone-task-list"
        );

        for (const tache of restantes) {

            listeRestantes.append(
                creerLigne(
                    tache,
                    null,
                    changerValidation
                )
            );
        }

        if (restantes.length === 0) {

            panneau.append(
                creerElement(
                    "p",
                    "secondary-text",
                    "Toutes les tâches du cycle " +
                    "ont été effectuées."
                )
            );

        } else {

            panneau.append(listeRestantes);
        }


        /* Tâches déjà effectuées */

        if (effectuees.length > 0) {

            panneau.append(
                creerElement(
                    "h4",
                    "task-group-title",
                    "Déjà effectuées dans ce cycle"
                )
            );

            const listeEffectuees = creerElement(
                "ul",
                "zone-task-list"
            );

            for (const tache of effectuees) {

                listeEffectuees.append(
                    creerLigne(
                        tache,
                        validations.get(tache.id),
                        changerValidation
                    )
                );
            }

            panneau.append(listeEffectuees);
        }


        /* Bouton Nouveau cycle */

        const pied = creerElement(
            "div",
            "zone-actions"
        );

        const boutonCycle = creerElement(
            "button",
            "action-button zone-reset-button",
            "Nouveau cycle"
        );

        boutonCycle.type = "button";

        boutonCycle.addEventListener(
            "click",
            () => {

                const confirmation = window.confirm(
                    "Démarrer un nouveau cycle pour " +
                    zone.name +
                    " ? Les cases seront remises à zéro, " +
                    "mais l’historique sera conservé."
                );

                if (!confirmation) return;

                executerAction(
                    () => nouveauCycle(
                        zone.zone_key,
                        cycle.id
                    )
                );
            }
        );

        pied.append(boutonCycle);
        panneau.append(pied);
    }


    /* Création des cartes colorées */

    for (const zone of zones) {

        const tachesZone = taches.filter(
            tache =>
                tache.zone_key === zone.zone_key
        );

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

        const progression = creerElement(
            "div",
            "progress-track"
        );

        progression.append(
            creerElement(
                "div",
                "progress-bar"
            )
        );

        carte.append(

            creerElement(
                "span",
                "zone-name",
                zone.name
            ),

            creerElement(
                "span",
                "zone-info"
            ),

            progression

        );

        actualiserCarte(
            carte,
            tachesZone,
            validationsInitiales
        );

        carte.addEventListener("click", () => {

            if (enCours) return;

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

            ouvrirZone(
                zone,
                carte,
                tachesZone,
                version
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

    const [
        zonesResult,
        tasksResult,
        cyclesResult
    ] = await Promise.all([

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
            .order("id"),

        supabase
            .from("sohome_cycles")
            .select("id,zone_key")
            .eq("user_id", user.id)
            .is("closed_at", null)

    ]);

    if (zonesResult.error) throw zonesResult.error;

    if (tasksResult.error) throw tasksResult.error;

    if (cyclesResult.error) throw cyclesResult.error;


    /* Progression des cycles actifs */

    const cyclesIds = cyclesResult.data.map(
        cycle => cycle.id
    );

    let validationsInitiales = new Map();

    if (cyclesIds.length > 0) {

        const { data: historique, error } =
            await supabase
                .from("sohome_history")
                .select(
                    "task_id,completed_on"
                )
                .eq("user_id", user.id)
                .eq("event_type", "task")
                .in("cycle_id", cyclesIds)
                .is("voided_at", null);

        if (error) throw error;

        validationsInitiales = new Map(
            historique.map(entree => [
                entree.task_id,
                entree
            ])
        );
    }

    const zones = zonesResult.data;
    const taches = tasksResult.data;


    /* Les quatre zones principales */

    afficherGroupe(

        user,

        zones.filter(
            zone => zone.is_rotating
        ),

        taches,

        validationsInitiales,

        document.getElementById(
            "zones-content"
        ),

        "zone-detail-rotation"

    );


    /* Le second étage */

    afficherGroupe(

        user,

        zones.filter(
            zone => !zone.is_rotating
        ),

        taches,

        validationsInitiales,

        document.getElementById(
            "upstairs-content"
        ),

        "zone-detail-etage"

    );
}
