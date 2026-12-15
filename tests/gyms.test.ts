import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FrameDB } from '../src/data/db'
import { applyGymAlternativeDefaults } from '../src/data/gyms'
import { applyProgram, exportProgram, validateProgram } from '../src/data/program'
import * as R from '../src/data/repo'
import { FRFB_V2, GYM_ALTERNATIVES } from '../src/data/seed/frfb-v2'
import { seedExercises } from '../src/data/seed/exercises'
import { withSettingsDefaults } from '../src/domain/defaults'
import * as S from '../src/domain/session'
import { newId } from '../src/lib/id'

let db: FrameDB
let n = 0
beforeEach(async () => {
  db = new FrameDB(`gyms-${++n}`)
  await db.open()
})
afterEach(async () => {
  await db.delete()
})

const libIds = new Set(seedExercises(0).map((e) => e.id))

async function workout(alternatives?: Record<string, string>) {
  const program = await R.getActiveProgram(db)
  const t = await R.createTemplate(program!.id, 'Teste', db)
  const after = await R.addTemplateExercise(t.id, 'elevacao-lateral-maquina-unilateral', db)
  await R.addTemplateExercise(t.id, 'rosca-polia', db)
  if (alternatives) await R.updateTemplateExercise(t.id, after.exercises[0].id, { alternatives }, db)
  return t
}

async function logAndFinish(sessionId: string, weightKg: number) {
  await R.mutateSession(sessionId, (s, now) => S.addSet(s, 0, { kind: 'working', weightKg, reps: 8, rir: 1 }, now, newId, { warmupStartsTimer: false }), db)
  await R.mutateSession(sessionId, (s, now) => S.finishSession(s, now), db)
}

describe('gyms', () => {
  it('has FIRE and SKY FIT by default, also for settings saved before gyms existed', async () => {
    const s = await R.getSettings(db)
    expect(s.gyms.map((g) => g.name)).toEqual(['FIRE', 'SKY FIT'])
    expect(withSettingsDefaults({ trainingDays: [1] }).gyms).toHaveLength(2)
  })

  it('uses the alternative only at the gym that lacks the machine, and records the gym', async () => {
    const t = await workout({ fire: 'elevacao-lateral-polia' })
    const atFire = await R.startSession(t.id, 'fire', db)
    expect(atFire).toMatchObject({ gymId: 'fire', gymName: 'FIRE' })
    expect(atFire.exercises[0]).toMatchObject({
      exerciseId: 'elevacao-lateral-polia',
      substitutedFor: { exerciseId: 'elevacao-lateral-maquina-unilateral' },
      prescription: { workingSets: 2, repMin: 6, repMax: 10 },
    })
    expect(atFire.exercises[1].exerciseId).toBe('rosca-polia')
    expect(atFire.exerciseIds).toContain('elevacao-lateral-polia')
    expect((await R.getSettings(db)).lastGymId).toBe('fire')
    await R.mutateSession(atFire.id, (s, now) => S.discardSession(s, now), db)

    const atSky = await R.startSession(t.id, 'skyfit', db)
    expect(atSky.exercises[0].exerciseId).toBe('elevacao-lateral-maquina-unilateral')
    expect(atSky.exercises[0].substitutedFor).toBeUndefined()
  })

  it('keeps load references per gym, even for the same exercise', async () => {
    const t = await workout()
    // Before gyms existed: no gymId.
    const old = await R.startSession(t.id, null, db)
    await logAndFinish(old.id, 10)
    // With no history of its own, a gym falls back to the old sessions.
    expect((await R.lastPerformance('elevacao-lateral-maquina-unilateral', 'fire', db))?.working[0].weightKg).toBe(10)

    const fire = await R.startSession(t.id, 'fire', db)
    await logAndFinish(fire.id, 20)
    const sky = await R.startSession(t.id, 'skyfit', db)
    await logAndFinish(sky.id, 30)

    expect((await R.lastPerformance('elevacao-lateral-maquina-unilateral', 'fire', db))?.working[0].weightKg).toBe(20)
    expect((await R.lastPerformance('elevacao-lateral-maquina-unilateral', 'skyfit', db))?.working[0].weightKg).toBe(30)
    // Without a gym (exercise page): everything, newest first, with gym names.
    const all = await R.exerciseHistory('elevacao-lateral-maquina-unilateral', null, db)
    expect(all.map((h) => h.gymName)).toEqual(['SKY FIT', 'FIRE', undefined])
  })
})

describe('FRFB V2.3 alternatives', () => {
  it('ships the agreed swaps: FIRE has no lateral raise machine, SKY FIT no incline fly machine', () => {
    expect(GYM_ALTERNATIVES).toEqual({
      'elevacao-lateral-maquina-unilateral': { fire: 'elevacao-lateral-polia' },
      'crucifixo-inclinado-maquina': { skyfit: 'crossover' },
      'kelso-shrug': { fire: 'kelso-remada-curvada' },
      pendulo: { skyfit: 'agachamento-hack' },
    })
    expect(validateProgram(JSON.stringify(FRFB_V2), libIds).ok).toBe(true)
  })

  it('rejects a ficha whose alternative is not a known exercise', () => {
    const bad = structuredClone(FRFB_V2)
    bad.workouts[0].exercises[0].alternatives = { fire: 'nao-existe' }
    expect(validateProgram(bad, libIds)).toMatchObject({ ok: false, error: 'unknownExercise', detail: 'nao-existe' })
  })

  it('survives export and import', async () => {
    await applyProgram(FRFB_V2, db)
    const file = await exportProgram(db)
    expect(file.workouts[0].exercises[0].alternatives).toEqual({ fire: 'elevacao-lateral-polia' })
  })

  it('is added once to a V2.3 loaded before alternatives existed, without overriding choices', async () => {
    const plain = structuredClone(FRFB_V2)
    for (const w of plain.workouts) for (const e of w.exercises) delete e.alternatives
    await applyProgram(plain, db)
    const program = await R.getActiveProgram(db)
    const [frameA] = await R.listTemplates(program!.id, db)
    // The user already cleared the incline fly alternative.
    await R.updateTemplateExercise(frameA.id, frameA.exercises[2].id, { alternatives: {} }, db)

    expect(await applyGymAlternativeDefaults(db)).toBe(2) // lateral raise and Kelso
    const after = (await db.templates.get(frameA.id))!
    expect(after.exercises[0]).toMatchObject({ exerciseId: 'elevacao-lateral-maquina-unilateral', workingSets: 4, alternatives: { fire: 'elevacao-lateral-polia' } })
    expect(after.exercises[2].alternatives).toEqual({})
    expect(await applyGymAlternativeDefaults(db)).toBe(0)
  })

  it('gives the pendulum (swapped in by the user) the hack squat at SKY FIT', async () => {
    await applyProgram(FRFB_V2, db)
    const program = await R.getActiveProgram(db)
    const fbA = (await R.listTemplates(program!.id, db))[1]
    const hack = fbA.exercises.find((e) => e.exerciseId === 'agachamento-hack')!
    await R.updateTemplateExercise(fbA.id, hack.id, { exerciseId: 'pendulo' }, db)
    expect(await applyGymAlternativeDefaults(db)).toBe(1)
    const pend = (await db.templates.get(fbA.id))!.exercises.find((e) => e.exerciseId === 'pendulo')!
    expect(pend.alternatives).toEqual({ skyfit: 'agachamento-hack' })
    const s = await R.startSession(fbA.id, 'skyfit', db)
    expect(s.exercises.find((e) => e.substitutedFor?.exerciseId === 'pendulo')?.exerciseId).toBe('agachamento-hack')
  })
})

describe('managing gyms', () => {
  it('adds with a unique stable id, renames without changing the id, and keeps one gym active', async () => {
    const { addGym, renameGym, setGymArchived, activeGyms } = await import('../src/domain/gyms')
    let gyms = addGym([{ id: 'fire', name: 'FIRE' }, { id: 'skyfit', name: 'SKY FIT' }], '  Smart Fit ')
    expect(gyms[2]).toEqual({ id: 'smartfit', name: 'Smart Fit' })
    expect(addGym(gyms, 'smart fit')[3].id).toBe('smartfit2')
    expect(addGym(gyms, '   ')).toBe(gyms)
    gyms = renameGym(gyms, 'smartfit', 'Smart Fit Centro')
    expect(gyms[2]).toEqual({ id: 'smartfit', name: 'Smart Fit Centro' })
    gyms = setGymArchived(gyms, 'fire', true)
    expect(activeGyms(gyms).map((g) => g.id)).toEqual(['skyfit', 'smartfit'])
    gyms = setGymArchived(setGymArchived(gyms, 'skyfit', true), 'smartfit', true)
    expect(activeGyms(gyms).map((g) => g.id)).toEqual(['smartfit'])
    expect(activeGyms(setGymArchived(gyms, 'fire', false)).map((g) => g.id)).toEqual(['fire', 'smartfit'])
  })

  it('history of a deactivated gym stays and is used again if it is reactivated', async () => {
    const t = await workout()
    const fire = await R.startSession(t.id, 'fire', db)
    await logAndFinish(fire.id, 20)
    const s = await R.getSettings(db)
    await R.updateSettings({ gyms: s.gyms.map((g) => (g.id === 'fire' ? { ...g, archived: true } : g)) }, db)
    expect((await R.lastPerformance('elevacao-lateral-maquina-unilateral', 'fire', db))?.working[0].weightKg).toBe(20)
  })
})

describe('load step per gym', () => {
  it('uses the gym step for the suggestion, falling back to the exercise step', async () => {
    const { gymStepKg } = await import('../src/domain/gyms')
    const { suggestProgression } = await import('../src/domain/progression')
    const ex = { loadStepKg: 2.5, loadStepByGym: { skyfit: 4 }, lowerBody: false, category: 'compound' as const }
    expect(gymStepKg(ex, 'skyfit')).toBe(4)
    expect(gymStepKg(ex, 'fire')).toBe(2.5)
    expect(gymStepKg(ex, null)).toBe(2.5)
    const sets = [9, 9].map((reps) => ({ id: newId(), kind: 'working' as const, weightKg: 68, reps, rir: 1, completedAt: 0, restBeforeSec: null }))
    const input = { prescription: { workingSets: 2, repMin: 5, repMax: 9, rirTarget: 1 }, lastWorkingSets: sets, rirTolerance: 1 }
    expect(suggestProgression({ ...input, exercise: { ...ex, loadStepKg: gymStepKg(ex, 'skyfit') } })).toMatchObject({ kind: 'increase', toKg: 72 })
    expect(suggestProgression({ ...input, exercise: { ...ex, loadStepKg: gymStepKg(ex, 'fire') } })).toMatchObject({ kind: 'increase', toKg: 70.5 })
  })

  it('is saved on the exercise and survives a backup round trip', async () => {
    const { createBackup, restoreBackup, validateBackup } = await import('../src/data/backup')
    await R.updateExercise('puxada-neutra', { loadStepByGym: { skyfit: 4 } }, db)
    const backup = await createBackup(db)
    const v = validateBackup(JSON.stringify(backup))
    expect(v.ok).toBe(true)
    if (v.ok) await restoreBackup(v.backup, db)
    expect((await db.exercises.get('puxada-neutra'))?.loadStepByGym).toEqual({ skyfit: 4 })
  })
})

describe('Kelso at FIRE (15/12/2026)', () => {
  it('reaches an install that already applied the first alternatives, without touching edited ones', async () => {
    const plain = structuredClone(FRFB_V2)
    for (const w of plain.workouts) for (const e of w.exercises) if (e.exerciseId === 'kelso-shrug') delete e.alternatives
    await applyProgram(plain, db)
    await db.meta.put({ key: 'gymAlternativesSeed', value: 1 })
    expect(await applyGymAlternativeDefaults(db)).toBe(1)
    const program = await R.getActiveProgram(db)
    const [frameA] = await R.listTemplates(program!.id, db)
    const kelso = frameA.exercises.find((e) => e.exerciseId === 'kelso-shrug')!
    expect(kelso.alternatives).toEqual({ fire: 'kelso-remada-curvada' })
    expect(await db.exercises.get('kelso-remada-curvada')).toBeTruthy()
    const s = await R.startSession(frameA.id, 'fire', db)
    expect(s.exercises.find((e) => e.substitutedFor?.exerciseId === 'kelso-shrug')?.name).toBe('Encolhimento na máquina de remada (Kelso)')
  })
})
