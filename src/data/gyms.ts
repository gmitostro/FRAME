import { db, type FrameDB } from './db'
import { GYM_ALTERNATIVES } from './seed/frfb-v2'

const KEY = 'gymAlternativesSeed'

/**
 * One-time: adds the agreed gym alternatives to the workouts already loaded
 * (FRFB V2.3 loaded before alternatives existed). Only exercises that have
 * no alternatives yet are touched; the planned exercise and its
 * prescription never change. Returns how many exercises were updated.
 */
export async function applyGymAlternativeDefaults(database: FrameDB = db): Promise<number> {
  if ((await database.meta.get(KEY))?.value === 1) return 0
  let changed = 0
  await database.transaction('rw', database.templates, database.meta, async () => {
    const templates = await database.templates.toArray()
    for (const tpl of templates) {
      let touched = false
      const exercises = tpl.exercises.map((te) => {
        const alt = GYM_ALTERNATIVES[te.exerciseId]
        if (!alt || te.alternatives !== undefined) return te
        touched = true
        changed++
        return { ...te, alternatives: { ...alt } }
      })
      if (touched) await database.templates.put({ ...tpl, exercises, updatedAt: Date.now() })
    }
    await database.meta.put({ key: KEY, value: 1 })
  })
  return changed
}
