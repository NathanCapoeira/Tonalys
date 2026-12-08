import { create } from 'zustand'
import { LearningRepository, type Attempt, type Session } from './engines/learning'

const repository = new LearningRepository()
const currentSession = { id: crypto.randomUUID(), startedAt: Date.now() }
let readRevision = 0

interface LearningState {
  attempts: Attempt[]
  sessions: Session[]
  error: string
  refresh(): Promise<void>
  record(attempt: Omit<Attempt, 'sessionId'>): Promise<boolean>
}

export const useLearning = create<LearningState>((set, get) => ({
  attempts: [], sessions: [], error: '',
  async refresh() {
    const revision = ++readRevision
    try {
      const data = await repository.history()
      if (revision === readRevision) set({ ...data, error: '' })
    } catch {
      if (revision === readRevision) set({ error: 'Histórico local indisponível.' })
    }
  },
  async record(attempt) {
    try {
      await repository.record(currentSession, { ...attempt, sessionId: currentSession.id })
      await get().refresh()
      return true
    } catch {
      set({ error: 'Não foi possível salvar a tentativa neste dispositivo.' })
      return false
    }
  },
}))
