import type { ProgramFile } from '../program'

/**
 * FRFB V2.3, built with the user in a coaching conversation (07/12/2026).
 * See DECISION_LOG T-004. Changes from V1:
 * - Days Mon, Tue, Thu, Fri (Wednesday off).
 * - Every exercise 5–9 reps (user preference; hypertrophy works across loads
 *   when sets end near failure [STR-06, STR-25]).
 * - Machines instead of free weights (time; no outcome difference [STR-06]).
 * - Rear-delt isolation removed (indirect work from pulls/rows).
 * - Kelso shrug, Kenan flaps, Toosa curl, incline machine fly added by choice.
 * - Seated leg curl replaces the Romanian deadlift (user choice; no hinge
 *   pattern this block, see T-004).
 * - Myo-reps on Thursday's lateral raise: logged as the activation set only.
 *
 * Gym alternatives (user, 08/12/2026): FIRE has no single-arm lateral raise
 * machine; SKY FIT has no incline fly machine. See GYM_ALTERNATIVES.
 */
/** V2.4 step (10/12/2026, DECISION_LOG T-005). */
export const PUXADA_UNI = 'V2.4: volume extra de dorsal. Se o ombro estalar com dor no kenan flaps, esta puxada assume o lugar dele.'

const MYO =
  'Myo-reps na última série: ativação perto da falha (RIR ~1), depois 2–3 mini-séries de poucas reps com pausas de algumas respirações. Registre só a ativação; anote as mini-séries aqui.'

export const FRFB_V2: ProgramFile = {
  format: 'frame-program',
  version: 1,
  name: 'FRFB V2.4',
  source: 'Conversa de coaching, 07/12/2026',
  workouts: [
    {
      name: 'Frame A',
      weekday: 1,
      notes: 'Ênfase: deltoide lateral, dorsais e bíceps. Todos os exercícios em 5–9 reps.',
      exercises: [
        { exerciseId: 'elevacao-lateral-maquina-unilateral', workingSets: 4, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'Prioridade. Descanso de 2:00 após os dois lados.', alternatives: { fire: 'elevacao-lateral-polia' } },
        { exerciseId: 'puxada-neutra', workingSets: 2, warmupSets: 2, repMin: 5, repMax: 9, rirTarget: 2, restSec: 180, notes: 'Descanso 2:30–3:00.' },
        { exerciseId: 'crucifixo-inclinado-maquina', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'RIR 1–2. Na polia: de baixo para cima.', alternatives: { skyfit: 'crossover' } },
        { exerciseId: 'kelso-shrug', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'RIR 1–2. Trapézio médio e parte alta das costas.', alternatives: { fire: 'kelso-remada-curvada' } },
        { exerciseId: 'rosca-scott', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120 },
        { exerciseId: 'abdominal-polia', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 90 },
      ],
    },
    {
      name: 'Full Body A',
      weekday: 2,
      notes: 'Ênfase: peito, quadríceps e estímulo geral.',
      exercises: [
        { exerciseId: 'supino-inclinado-maquina', workingSets: 3, warmupSets: 2, repMin: 5, repMax: 9, rirTarget: 2, restSec: 180, notes: 'Descanso 2:30–3:00.' },
        { exerciseId: 'agachamento-hack', workingSets: 3, warmupSets: 2, repMin: 5, repMax: 9, rirTarget: 2, restSec: 180, notes: 'Descanso 2:30–3:00.' },
        { exerciseId: 'cadeira-flexora', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120 },
        { exerciseId: 'remada-baixa', workingSets: 2, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 2, restSec: 150 },
        { exerciseId: 'rosca-polia', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 90 },
        { exerciseId: 'triceps-barra-polia', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'Cotovelos estáveis. Se o cotovelo incomodar, troque pela corda.' },
      ],
    },
    {
      name: 'Frame B',
      weekday: 4,
      notes: 'Ênfase: dorsais, deltoide lateral e braços.',
      exercises: [
        { exerciseId: 'elevacao-lateral-polia', workingSets: 3, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: MYO },
        { exerciseId: 'kenan-flaps', workingSets: 3, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'RIR 1–2. Adução no plano frontal.' },
        { exerciseId: 'puxada-unilateral', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 2, restSec: 150, notes: PUXADA_UNI },
        { exerciseId: 'toosa-curl', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120 },
        { exerciseId: 'triceps-overhead-polia', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'Se o cotovelo incomodar, troque pela corda.' },
      ],
    },
    {
      name: 'Full Body B',
      weekday: 5,
      notes: 'Ênfase: peito, pernas e complemento de costas e tríceps.',
      exercises: [
        { exerciseId: 'supino-maquina', workingSets: 3, warmupSets: 2, repMin: 5, repMax: 9, rirTarget: 2, restSec: 180, notes: 'Descanso 2:30–3:00.' },
        { exerciseId: 'mesa-flexora', workingSets: 3, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120 },
        { exerciseId: 'leg-press', workingSets: 2, warmupSets: 1, repMin: 5, repMax: 9, rirTarget: 2, restSec: 150 },
        { exerciseId: 'puxada-aberta', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 2, restSec: 150 },
        { exerciseId: 'triceps-corda', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120 },
        { exerciseId: 'panturrilha-em-pe', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 1, restSec: 120, notes: 'Pausa breve no alongamento.' },
      ],
    },
  ],
}

/**
 * Gym alternatives of FRFB V2.3, by planned exercise. Also applied once to
 * an already loaded V2.3 (data/gyms.ts), so nothing has to be reloaded.
 */
export const GYM_ALTERNATIVES: Record<string, Record<string, string>> = {
  ...Object.fromEntries(FRFB_V2.workouts.flatMap((w) => w.exercises.filter((e) => e.alternatives).map((e) => [e.exerciseId, e.alternatives!]))),
  // The user swapped the hack squat for the pendulum in the app (pendulum
  // arrived at FIRE, early 12/2026); SKY FIT has no pendulum, only the hack.
  pendulo: { skyfit: 'agachamento-hack' },
}
