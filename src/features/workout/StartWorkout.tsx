import { MapPin } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useExerciseMap, useSettings } from '../../app/hooks'
import { Sheet } from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { requestPersistentStorage } from '../../data/db'
import { ActiveSessionExistsError, getActiveSession, startSession } from '../../data/repo'
import { activeGyms } from '../../domain/gyms'
import type { Exercise, Gym, WorkoutTemplate } from '../../domain/types'
import { t } from '../../i18n'
import { unlockAudio } from '../../lib/feedback'

/** Planned exercises that change at a gym: [planned name, alternative name]. */
export function gymSwaps(tpl: WorkoutTemplate, gymId: string, exMap: Map<string, Exercise>): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const te of tpl.exercises) {
    const alt = te.alternatives?.[gymId]
    const altEx = alt ? exMap.get(alt) : undefined
    if (altEx && alt !== te.exerciseId) out.push([exMap.get(te.exerciseId)?.namePt ?? '—', altEx.namePt])
  }
  return out
}

/** Gyms with the one picked last first. */
export function orderGyms(gyms: Gym[], lastGymId: string | null): Gym[] {
  return [...gyms].sort((a, b) => Number(b.id === lastGymId) - Number(a.id === lastGymId))
}

/**
 * Starts a workout, or opens the one already running. With two or more gyms
 * it first asks where the user is, so the planned alternatives are used.
 * Render the returned sheet in the page.
 */
export function useStartWorkout(): { start: (tpl: WorkoutTemplate) => void; sheet: ReactNode } {
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const exMap = useExerciseMap()
  const [pending, setPending] = useState<WorkoutTemplate | null>(null)

  const go = useCallback(
    async (tpl: WorkoutTemplate, gymId: string | null) => {
      unlockAudio()
      void requestPersistentStorage()
      setPending(null)
      try {
        await startSession(tpl.id, gymId)
        navigate('/treino')
      } catch (err) {
        if (err instanceof ActiveSessionExistsError) {
          toast.show(t('program.activeElsewhere'))
          navigate('/treino')
        } else {
          console.error(err)
          toast.show(t('errors.saveFailed'), { kind: 'error' })
        }
      }
    },
    [navigate, toast],
  )

  const start = useCallback(
    (tpl: WorkoutTemplate) => {
      unlockAudio()
      const gyms = activeGyms(settings?.gyms ?? [])
      if (gyms.length < 2) {
        void go(tpl, gyms[0]?.id ?? null)
        return
      }
      void getActiveSession().then((active) => {
        if (active) {
          toast.show(t('program.activeElsewhere'))
          navigate('/treino')
        } else setPending(tpl)
      })
    },
    [settings, go, toast, navigate],
  )

  const sheet =
    settings && exMap ? (
      <Sheet open={pending !== null} title={t('gym.pickTitle')} onClose={() => setPending(null)}>
        <div className="stack" style={{ gap: 'var(--s-3)' }}>
          {pending &&
            orderGyms(activeGyms(settings.gyms), settings.lastGymId).map((g) => {
              const swaps = gymSwaps(pending, g.id, exMap)
              return (
                <button key={g.id} className={`btn btn-block btn-lg gym-option ${g.id === settings.lastGymId ? 'btn-primary' : ''}`} onClick={() => void go(pending, g.id)}>
                  <span className="row" style={{ gap: 8 }}>
                    <MapPin size={18} /> {g.name}
                  </span>
                  <span className="xs" style={{ fontWeight: 450, opacity: 0.85 }}>
                    {swaps.length === 0 ? t('gym.noSwaps') : swaps.map(([from, to]) => t('gym.swap', { from, to })).join(' · ')}
                  </span>
                </button>
              )
            })}
        </div>
      </Sheet>
    ) : null

  return { start, sheet }
}
