import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FrameDB } from '../src/data/db'
import { applyProgram } from '../src/data/program'
import { FRFB_V2 } from '../src/data/seed/frfb-v2'
import { applyFrfbV24Step } from '../src/data/steps'

let db: FrameDB
let n = 0
beforeEach(async () => { db = new FrameDB(`steps-${++n}`); await db.open() })
afterEach(async () => { await db.delete() })

// The V2.3 the user loaded: Frame A lateral raise 3 sets, no single-arm pulldown on Thursday.
const V23 = {
  ...FRFB_V2,
  name: 'FRFB V2.3',
  workouts: FRFB_V2.workouts.map((w) => ({
    ...w,
    exercises: w.exercises
      .filter((e) => !(w.name === 'Frame B' && e.exerciseId === 'puxada-unilateral'))
      .map((e) => (e.exerciseId === 'elevacao-lateral-maquina-unilateral' ? { ...e, workingSets: 3 } : e)),
  })),
}

describe('FRFB V2.4 step', () => {
  it('edits a loaded V2.3 in place, keeping user edits, and runs once', async () => {
    await applyProgram(V23, db)
    const before = await db.templates.toArray()
    const fullA = before.find((t) => t.name === 'Full Body A')!
    await db.templates.put({ ...fullA, exercises: fullA.exercises.map((e, i) => (i === 0 ? { ...e, notes: 'minha nota' } : e)) })

    expect(await applyFrfbV24Step(db)).toBe(2)
    const after = await db.templates.toArray()
    const a = after.find((t) => t.name === 'Frame A')!
    const b = after.find((t) => t.name === 'Frame B')!
    expect(a.exercises[0]).toMatchObject({ exerciseId: 'elevacao-lateral-maquina-unilateral', workingSets: 4 })
    expect(b.exercises.map((e) => e.exerciseId)).toEqual(['elevacao-lateral-polia', 'kenan-flaps', 'puxada-unilateral', 'toosa-curl', 'triceps-overhead-polia'])
    expect(b.exercises[2]).toMatchObject({ workingSets: 2, repMin: 5, repMax: 9, rirTarget: 2 })
    expect(after.find((t) => t.name === 'Full Body A')!.exercises[0].notes).toBe('minha nota')
    expect((await db.programs.toArray()).find((p) => p.isActive)!.name).toBe('FRFB V2.4')
    expect(await applyFrfbV24Step(db)).toBe(0)
  })

  it('leaves other programs alone', async () => {
    const before = JSON.stringify(await db.templates.toArray())
    expect(await applyFrfbV24Step(db)).toBe(0)
    expect(JSON.stringify(await db.templates.toArray())).toBe(before)
  })
})
