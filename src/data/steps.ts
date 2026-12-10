import { db, type FrameDB } from './db'
import { newId } from '../lib/id'
import { PUXADA_UNI } from './seed/frfb-v2'

const KEY = 'frfbV24Step'

/**
 * One-time, approved by the user (10/12/2026, DECISION_LOG T-005): first
 * volume step of FRFB V2. Edits the active FRFB V2.x workouts in place so
 * any other edits the user made are kept:
 * - Frame A: single-arm machine lateral raise 3 -> 4 working sets;
 * - Frame B: adds single-arm pulldown (2 x 5–9, RIR 2) after Kenan flaps.
 * Does nothing on other programs or when the change is already there.
 */
export async function applyFrfbV24Step(database: FrameDB = db): Promise<number> {
  if ((await database.meta.get(KEY))?.value === 1) return 0
  let changed = 0
  await database.transaction('rw', database.programs, database.templates, database.meta, async () => {
    const program = (await database.programs.toArray()).find((p) => p.isActive)
    if (program && /^FRFB V2\.[0-3]$/.test(program.name)) {
      const templates = (await database.templates.toArray()).filter((t) => t.programId === program.id)
      for (const tpl of templates) {
        let exercises = tpl.exercises
        if (tpl.name === 'Frame A') {
          exercises = exercises.map((e) => {
            if (e.exerciseId !== 'elevacao-lateral-maquina-unilateral' || e.workingSets !== 3) return e
            changed++
            return { ...e, workingSets: 4 }
          })
        }
        if (tpl.name === 'Frame B' && !exercises.some((e) => e.exerciseId === 'puxada-unilateral')) {
          const at = exercises.findIndex((e) => e.exerciseId === 'kenan-flaps')
          if (at >= 0) {
            exercises = [...exercises.slice(0, at + 1), { id: newId(), exerciseId: 'puxada-unilateral', workingSets: 2, warmupSets: 0, repMin: 5, repMax: 9, rirTarget: 2, restSec: 150, notes: PUXADA_UNI }, ...exercises.slice(at + 1)]
            changed++
          }
        }
        if (exercises !== tpl.exercises) await database.templates.put({ ...tpl, exercises, updatedAt: Date.now() })
      }
      if (changed) await database.programs.put({ ...program, name: 'FRFB V2.4', updatedAt: Date.now() })
    }
    await database.meta.put({ key: KEY, value: 1 })
  })
  return changed
}
