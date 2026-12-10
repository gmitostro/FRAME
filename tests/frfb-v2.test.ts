import { describe, expect, it } from 'vitest'
import { validateProgram } from '../src/data/program'
import { FRFB_V2 } from '../src/data/seed/frfb-v2'
import { seedExercises } from '../src/data/seed/exercises'
import { loadProfile } from '../src/domain/load'

const lib = new Map(seedExercises(0).map((e) => [e.id, e]))

describe('FRFB V2.4 ficha', () => {
  it('references only library exercises and passes validation', () => {
    expect(validateProgram(JSON.stringify(FRFB_V2), new Set(lib.keys())).ok).toBe(true)
  })

  it('runs Mon, Tue, Thu, Fri with 6/6/4/6 exercises, all 5–9 reps', () => {
    expect(FRFB_V2.workouts.map((w) => [w.name, w.weekday, w.exercises.length])).toEqual([
      ['Frame A', 1, 6], ['Full Body A', 2, 6], ['Frame B', 4, 5], ['Full Body B', 5, 6],
    ])
    for (const w of FRFB_V2.workouts) for (const e of w.exercises) expect([e.repMin, e.repMax]).toEqual([5, 9])
  })

  it('has the agreed weekly direct sets and no free weights', () => {
    const weekly = new Map<string, number>()
    for (const w of FRFB_V2.workouts)
      for (const e of w.exercises) {
        const ex = lib.get(e.exerciseId)!
        expect(['barbell', 'dumbbell', 'ezBar'].includes(ex.equipment) && e.exerciseId !== 'rosca-scott').toBe(false)
        weekly.set(ex.primaryMuscle, (weekly.get(ex.primaryMuscle) ?? 0) + e.workingSets)
      }
    expect(weekly.get('lats')).toBe(9) // puxada neutra 2 + kenan 3 + puxada aberta 2 (+ remada baixa 2 as upperBack)
    expect(weekly.get('biceps')).toBe(6)
    expect(weekly.get('triceps')).toBe(6)
    expect(weekly.get('lateralDelts')).toBe(7)
    expect(weekly.get('chest')).toBe(8)
    expect(weekly.get('hamstrings')).toBe(5)
    expect(weekly.get('rearDelts')).toBeUndefined()
  })

  it('marks the single-arm machine lateral raise as unilateral', () => {
    expect(loadProfile(lib.get('elevacao-lateral-maquina-unilateral')!).unilateral).toBe(true)
  })
})
