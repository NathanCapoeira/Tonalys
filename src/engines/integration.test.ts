import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { evaluate, intervalExercise, mysteryNote, seededRandom } from './exercises'
import { scheduleAudio, sequence } from './audio-plan'
import { LearningRepository, summarize } from './learning'

const mysteryOptions = { tonic: 'Db', scale: 'Maior', octave: 4, reference: 'known', knownNote: 'A4', answer: 'name' } as const

it('gera notas de forma reproduzível e associa som, grau e equivalência enarmônica', () => {
  const generate = (seed: number) => {
    const random = seededRandom(seed)
    return Array.from({ length: 16 }, () => mysteryNote(mysteryOptions, random).correct.id)
  }
  expect(generate(55)).toEqual(generate(55))
  expect(new Set(generate(55)).size).toBeGreaterThan(1)
  const note = mysteryNote(mysteryOptions, () => 0)
  expect(note.question[0].notes).toEqual([61])
  expect(note.reference[0].notes).toEqual([69])
  expect(evaluate(note, 'C♯').correct).toBe(true)
  expect(evaluate(note, 'C♯', false).correct).toBe(false)
  expect(note.comparison[note.correct.id]).toEqual(note.question)
  const degree = mysteryNote({ ...mysteryOptions, tonic: 'C', scale: 'Pentatônica maior', answer: 'degree', candidates: [60, 67] }, () => .99)
  expect(degree.correct.id).toBe('5')
  expect(degree.question[0].notes).toEqual([67])
  expect(new Set(degree.choices.map(choice => choice.id)).size).toBe(degree.choices.length)
  expect(() => mysteryNote({ ...mysteryOptions, candidates: [61] })).toThrow()
})

it('mantém o intervalo correto em cada direção e elimina escolhas repetidas', () => {
  const config = { start: 'C4', intervals: ['9M', '5P', '9M'] as const }
  const ascending = intervalExercise({ ...config, direction: 'ascending' }, () => 0)
  const descending = intervalExercise({ ...config, direction: 'descending' }, () => 0)
  const harmonic = intervalExercise({ ...config, direction: 'harmonic' }, () => 0)
  expect(ascending.question.map(event => event.notes)).toEqual([[60], [74]])
  expect(descending.question.map(event => event.notes)).toEqual([[60], [46]])
  expect(harmonic.question.map(event => event.notes)).toEqual([[60, 74]])
  expect(harmonic.choices).toHaveLength(2)
  expect(evaluate(harmonic, '9M').correct).toBe(true)
  expect(evaluate(harmonic, '5P').correct).toBe(false)
  expect(() => intervalExercise({ ...config, start: 'C8', direction: 'ascending' })).toThrow()
})

it('agenda polifonia e cancela reprodução anterior e falhas parciais', () => {
  const output = { cancel: vi.fn(), schedule: vi.fn() }
  const chord = sequence([60, 64, 67], { together: true })
  scheduleAudio(output, chord, 5)
  expect(output.cancel).toHaveBeenCalledTimes(1)
  expect(output.schedule).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ notes: [60, 64, 67] }), 5)
  output.schedule.mockImplementationOnce(() => { throw new Error('dispositivo indisponível') })
  expect(() => scheduleAudio(output, chord, 6)).toThrow('dispositivo indisponível')
  expect(output.cancel).toHaveBeenCalledTimes(3)
  expect(() => scheduleAudio(output, sequence([109]), 5)).toThrow()
})

it('persiste sessão, contagem de repetições, precisão e confusões em duas conexões', async () => {
  const repo = new LearningRepository('integration')
  const session = { id: 'test-session', startedAt: 10 }
  const first = { id: 'a', sessionId: session.id, time: 12, skill: 'intervalo', correct: false, answer: '3M', expected: '3m', replays: 2 }
  await expect(Promise.all([
    repo.record(session, first),
    repo.record(session, { ...first, id: 'b', time: 13, replays: 0 }),
    repo.record(session, { ...first, id: 'c', time: 14, correct: true, answer: '3m', replays: 1 }),
  ])).resolves.toHaveLength(3)
  const history = await new LearningRepository('integration').history()
  expect(history.sessions).toEqual([session])
  expect(history.attempts.map(attempt => attempt.id)).toEqual(['c', 'b', 'a'])
  const summary = summarize(history.attempts)
  expect(summary).toMatchObject({ total: 3, correct: 1, incorrect: 2, replays: 3, confusions: [{ count: 2 }] })
  expect(summary.skills.get('intervalo')?.accuracy).toBeCloseTo(1 / 3)
})
