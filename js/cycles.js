import { supabase } from "./supabase-config.js?v=1";


/* =========================
   ACTIONS SUR LES CYCLES
========================= */

async function actionCycle(
    zoneKey,
    action,
    cycleId = null,
    taskId = null,
    done = null
) {

    const { data, error } = await supabase.rpc(
        "sohome_apply_cycle_action_v1",
        {
            p_zone: zoneKey,
            p_action: action,
            p_cycle_id: cycleId,
            p_task_id: taskId,
            p_done: done
        }
    );

    if (error) throw error;

    return data;
}


/* =========================
   CHARGEMENT DU CYCLE ACTIF
========================= */

export async function chargerCycle(user, zoneKey) {

    for (let tentative = 0; tentative < 2; tentative++) {

        // Ouverture ou récupération du cycle actif

        const cycleId = await actionCycle(
            zoneKey,
            "open"
        );

        const { data: cycle, error: cycleError }
            = await supabase
                .from("sohome_cycles")
                .select(
                    "id,cycle_number,started_at"
                )
                .eq("user_id", user.id)
                .eq("zone_key", zoneKey)
                .eq("id", cycleId)
                .is("closed_at", null)
                .maybeSingle();

        if (cycleError) throw cycleError;

        // Un autre appareil a éventuellement
        // ouvert un nouveau cycle entre-temps.

        if (!cycle) continue;


        // Lecture des validations et des dernières réalisations

const { data: historique, error: historyError }
    = await supabase.rpc(
        "sohome_task_dates_v1",
        {
            p_zone: zoneKey,
            p_cycle_id: cycleId
        }
    );

if (historyError) throw historyError;


// Validations du cycle actuel

const validations = new Map(
    historique
        .filter(entree => entree.validation_id)
        .map(entree => [
            entree.task_id,
            {
                id: entree.validation_id,
                task_id: entree.task_id,
                completed_on: entree.completed_on
            }
        ])
);


// Dernières réalisations, tous cycles confondus

const dernieresRealisations = new Map(
    historique
        .filter(entree => entree.last_completed_on)
        .map(entree => [
            entree.task_id,
            entree.last_completed_on
        ])
);


return {
    cycle,
    validations,
    dernieresRealisations
};
    }

    throw new Error(
        "Le cycle a changé. Réouvre la zone."
    );
}


/* =========================
   COCHER OU DÉCOCHER
========================= */

export async function modifierValidation(
    zoneKey,
    cycleId,
    taskId,
    done
) {

    return await actionCycle(
        zoneKey,
        "task",
        cycleId,
        taskId,
        done
    );
}


/* =========================
   NOUVEAU CYCLE
========================= */

export async function nouveauCycle(
    zoneKey,
    cycleId
) {

    return await actionCycle(
        zoneKey,
        "reset",
        cycleId
    );
}


/* =========================
   FORMAT DES DATES
========================= */

export function formaterDate(date) {

    if (!date) return "";

    const [annee, mois, jour] = date.split("-");

    return `${jour}/${mois}/${annee}`;
}
