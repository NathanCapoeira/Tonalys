export interface Attempt {
  id: string
  sessionId: string
  time: number
  skill: string
  answer: string
  expected: string
  correct: boolean
  replays: number
  modality?: string
  settings?: Record<string, unknown>
  durationMs?: number
  playedNotes?: number[]
  expectedNotes?: number[]
}
export interface Session { id: string; startedAt: number }

export function summarize(attempts: readonly Attempt[]) {
  const skills = new Map<string, { total: number; correct: number; accuracy: number }>()
  const confusions = new Map<string, { skill: string; expected: string; answer: string; count: number }>()
  let replays = 0
  let correct = 0
  for (const attempt of attempts) {
    const { skill, expected, answer } = attempt
    const result = skills.get(skill) ?? { total: 0, correct: 0, accuracy: 0 }
    result.total++
    result.correct += Number(attempt.correct)
    result.accuracy = result.correct / result.total
    skills.set(skill, result)
    replays += attempt.replays
    correct += Number(attempt.correct)
    if (!attempt.correct) {
      const key = JSON.stringify([skill, expected, answer])
      const confusion = confusions.get(key) ?? { skill, expected, answer, count: 0 }
      confusion.count++
      confusions.set(key, confusion)
    }
  }
  return { total: attempts.length, correct, incorrect: attempts.length - correct, replays, skills,
    confusions: [...confusions.values()].filter(item => item.count > 1).sort((a, b) => b.count - a.count) }
}

export class LearningRepository {
  private database?: Promise<IDBDatabase>
  constructor(private readonly name = 'tonalys-learning') {}

  private open() {
    return this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1)
      request.onupgradeneeded = () => {
        for (const store of ['sessions', 'attempts']) request.result.createObjectStore(store, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); this.database = undefined }
        resolve(request.result)
      }
      request.onerror = () => reject(request.error)
    }).catch(error => { this.database = undefined; throw error })
  }

  private async run<T>(stores: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction) => () => T) {
    const db = await this.open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(stores, mode)
      const result = action(transaction)
      transaction.oncomplete = () => resolve(result())
      transaction.onabort = () => reject(transaction.error ?? new Error('Transação cancelada'))
    })
  }

  record(session: Session, attempt: Attempt) {
    if (attempt.sessionId !== session.id) throw new RangeError('A tentativa pertence a outra sessão')
    return this.run(['sessions', 'attempts'], 'readwrite', tx => {
      tx.objectStore('sessions').put(session)
      tx.objectStore('attempts').put(attempt)
      return () => undefined
    })
  }

  history() {
    return this.run(['sessions', 'attempts'], 'readonly', tx => {
      const sessions: IDBRequest<Session[]> = tx.objectStore('sessions').getAll()
      const attempts: IDBRequest<Attempt[]> = tx.objectStore('attempts').getAll()
      return () => ({
        sessions: sessions.result.sort((a, b) => b.startedAt - a.startedAt),
        attempts: attempts.result.sort((a, b) => b.time - a.time),
      })
    })
  }
}
