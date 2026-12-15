import type { Exercise, Gym } from './types'

/** Gyms offered when starting a workout (deactivated ones are kept for history). */
export function activeGyms(gyms: Gym[]): Gym[] {
  return gyms.filter((g) => !g.archived)
}

/** Load step of an exercise at a gym: the gym's own step, else the exercise's. */
export function gymStepKg(ex: Pick<Exercise, 'loadStepKg' | 'loadStepByGym'> | undefined, gymId: string | null | undefined): number {
  const own = gymId ? ex?.loadStepByGym?.[gymId] : undefined
  if (own && own > 0) return own
  return ex && ex.loadStepKg > 0 ? ex.loadStepKg : 2.5
}

function slug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 24) || 'academia'
  )
}

/** Adds a gym with a stable id derived from its name (unique). Empty names are ignored. */
export function addGym(gyms: Gym[], name: string): Gym[] {
  const clean = name.trim().slice(0, 30)
  if (!clean) return gyms
  const base = slug(clean)
  let id = base
  for (let i = 2; gyms.some((g) => g.id === id); i++) id = `${base}${i}`
  return [...gyms, { id, name: clean }]
}

/** Renames a gym. The id never changes, so history and alternatives keep pointing to it. */
export function renameGym(gyms: Gym[], id: string, name: string): Gym[] {
  const clean = name.trim().slice(0, 30)
  if (!clean) return gyms
  return gyms.map((g) => (g.id === id ? { ...g, name: clean } : g))
}

/** Deactivates or reactivates a gym. The last active gym cannot be deactivated. */
export function setGymArchived(gyms: Gym[], id: string, archived: boolean): Gym[] {
  if (archived && activeGyms(gyms).filter((g) => g.id !== id).length === 0) return gyms
  return gyms.map((g) => (g.id === id ? { ...g, archived: archived || undefined } : g))
}
