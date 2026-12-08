import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { planFrame, validateAudio } from './audio-plan'
import { LearningRepository } from './learning'
import { buildScale, midiToNote, pitchClasses, scales, tonics } from './music'
import { seededRandom } from './exercises'
import { defaultTiming, planTonalContext } from './tonal-context'
import { chordRound, evaluateRound, findTonic, intruderNote, melodicMemory, tonalMystery } from './training'
import { transition, type TrainingState } from './training-state'

const context = {
  tonic: 'C', scale: 'Maior', octave: 4, degrees: ['1', '2', '3', '4', '5', '6', '7'],
  octaveMode: 'fixed', answer: 'piano', frequency: 'always', direction: 'ascending', timing: defaultTiming,
} as const

describe('Tonal Context Training', () => {
  it('agenda escala completa, pausas, duas tônicas e alvo com as durações especificadas', () => {
    const round = tonalMystery(context, true, () => 0)
    const events = round.question
    expect(events.map(event => event.notes[0])).toEqual([60, 62, 64, 65, 67, 69, 71, 72, 60, 60, 60])
    expect(events.map(event => Math.round(event.offset * 1000))).toEqual([0, 400, 800, 1200, 1600, 2000, 2400, 2800, 3600, 4200, 5100])
    expect(events.map(event => event.duration)).toEqual([...Array(8).fill(.35), .45, .45, .9])
    expect(events.slice(-3).map(event => event.phase)).toEqual(['playingTonic', 'playingTonic', 'playingMystery'])
    expect(round.expectedNotes).toEqual([60])
    expect(planFrame(events, 3.9).active.flatMap(event => event.notes)).toEqual([60])
    expect(planFrame(events, 4.1).active).toEqual([])
    expect(planFrame(events, 4.4).active.flatMap(event => event.notes)).toEqual([60])
    expect(planFrame(events, 5.2).active.filter(event => event.phase !== 'playingMystery')).toEqual([])
    expect(planFrame(events, 6.01).done).toBe(true)
  })

  it('preserva o alvo, usa oitavas equivalentes e mantém a grafia dos graus', () => {
    const round = tonalMystery({ ...context, tonic: 'Db', frequency: 'first', octaveMode: 'variable' }, false, () => 0)
    expect(evaluateRound(round, 73).correct).toBe(true)
    expect(evaluateRound(round, 74).correct).toBe(false)
    expect(round.feedback).toContain('Db3 · grau 1')
    expect(round.question.map(event => event.phase)).not.toContain('playingScale')
    expect(round.full!.at(-1)!.notes).toEqual(round.question.at(-1)!.notes)
    const degree = tonalMystery({ ...context, tonic: 'Gb', answer: 'degree', degrees: ['4', '5'] }, true, () => 0)
    expect(degree.feedback).toContain('Cb5 · grau 4')
    expect(evaluateRound(degree, '4').correct).toBe(true)
    expect(evaluateRound(degree, 71).correct).toBe(false)
  })

  it('oferece os três sentidos, sem repetir a tônica superior na inversão', () => {
    const both = planTonalContext('C4', 'Pentatônica maior', 60, 'both', defaultTiming)
    expect(both.scale.map(event => event.notes[0])).toEqual([60, 62, 64, 67, 69, 72, 69, 67, 64, 62, 60])
    const down = planTonalContext('C4', 'Pentatônica maior', 60, 'descending', defaultTiming)
    expect(down.scale.map(event => event.notes[0])).toEqual([72, 69, 67, 64, 62, 60])
    expect(() => planTonalContext('C4', 'Maior', 60, 'ascending', { ...defaultTiming, step: 200 })).toThrow()
  })
})

it('bloqueia respostas durante o contexto, reproduções concorrentes e correção repetida', () => {
  let state: TrainingState = transition('idle', { type: 'start' })
  expect(state).toBe('loading')
  state = transition(state, { type: 'frame', phase: 'playingScale' })
  expect(transition(state, { type: 'answer', correct: true })).toBe('playingScale')
  expect(transition(state, { type: 'start' })).toBe('playingScale')
  state = transition(state, { type: 'cancel' })
  expect(transition(state, { type: 'finish', to: 'awaitingAnswer' })).toBe('cancelled')
  state = transition(state, { type: 'start' })
  state = transition(state, { type: 'frame', phase: 'playingMystery' })
  state = transition(state, { type: 'finish', to: 'awaitingAnswer' })
  state = transition(state, { type: 'answer', correct: true })
  expect(transition(state, { type: 'answer', correct: false })).toBe('correct')
  expect(transition(state, { type: 'complete' })).toBe('completed')
  expect(transition('loading', { type: 'failure' })).toBe('error')
})

it('aceita notas repetidas na memória e verifica altura e ordem exatas', () => {
  const repeated = melodicMemory({ tonic: 'C', scale: 'Maior', octave: 4, length: 8 }, () => 0)
  expect(repeated.expectedNotes).toEqual(Array(8).fill(60))
  expect(evaluateRound(repeated, repeated.expectedNotes).correct).toBe(true)
  expect(evaluateRound(repeated, Array(8).fill(72)).correct).toBe(false)
  const round = melodicMemory({ tonic: 'C', scale: 'Maior', octave: 4, length: 5 }, seededRandom(45))
  expect(evaluateRound(round, [...round.expectedNotes].reverse()).correct).toBe(false)
  expect(() => melodicMemory({ tonic: 'C', scale: 'Maior', octave: 4, length: 9 })).toThrow()
})

it('insere exatamente uma ocorrência externa em todas as escalas elegíveis', () => {
  const random = seededRandom(7)
  for (const tonic of tonics) for (const scale of Object.keys(scales) as (keyof typeof scales)[]) {
    const options = { tonic, scale, octave: 4 }
    if (scale === 'Cromática') { expect(() => intruderNote(options, random)).toThrow(); continue }
    const classes = new Set(buildScale(tonic + '4', scale).map(note => note.chroma))
    const round = intruderNote(options, random)
    const outsiders = round.question.flatMap((event, index) => classes.has(midiToNote(event.notes[0]).chroma) ? [] : [index])
    expect(outsiders).toEqual([Number(round.correct)])
  }
})

it('monta as quatro tríades com as mesmas alturas em modos simultâneo e arpejado', () => {
  const expected = { major: [60, 64, 67], minor: [60, 63, 67], diminished: [60, 63, 66], augmented: [60, 64, 68] }
  const qualities = Object.keys(expected) as (keyof typeof expected)[]
  for (const [index, quality] of qualities.entries()) for (const arpeggiated of [false, true]) {
    let roll = 0
    const round = chordRound({ root: 'C4', qualities, arpeggiated }, () => roll++ === 0 ? 0 : index / 4)
    expect(round.question.flatMap(event => event.notes)).toEqual(expected[quality])
    expect(round.question).toHaveLength(arpeggiated ? 3 : 1)
    expect(evaluateRound(round, quality).correct).toBe(true)
  }
})

it('fecha todos os modelos de tônica por V7 e resolução maior ou menor com terça explícita', () => {
  for (const mode of ['major', 'minor'] as const) for (const model of ['cadence', 'melody', 'scale'] as const) {
    for (const [index] of pitchClasses.entries()) {
      const round = findTonic({ mode, model }, () => index / 12)
      const root = 60 + index
      const dominant = round.question.at(-2)!.notes
      const resolution = round.question.at(-1)!.notes
      expect(dominant).toEqual([root - 5, root + 11, root + 14, root + 17])
      expect(resolution).toEqual([root, root + (mode === 'major' ? 4 : 3), root + 7, root + 12])
      expect(evaluateRound(round, root - 12).correct).toBe(true)
      validateAudio(round.question)
    }
  }
})

it('lê registros da Fase 01 junto das tentativas com novos campos no esquema v1', async () => {
  const name = 'existing-phase-one'
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sessions', { keyPath: 'id' }).put({ id: 'session', startedAt: 10 })
      request.result.createObjectStore('attempts', { keyPath: 'id' })
        .put({ id: 'legacy', sessionId: 'session', skill: 'nota/Maior/name', time: 11, correct: true, answer: '0', expected: '0', replays: 1 })
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
  const repository = new LearningRepository(name)
  const attempt = { id: 'new', sessionId: 'session', modality: 'memory', skill: 'memória/2', time: 12,
    correct: true, answer: '60,62', expected: '60,62', replays: 2, durationMs: 1400,
    settings: { length: 2 }, playedNotes: [60, 62], expectedNotes: [60, 62] }
  await repository.record({ id: 'session', startedAt: 10 }, attempt)
  await repository.record({ id: 'session', startedAt: 10 }, attempt)
  const history = await repository.history()
  expect(history.sessions).toHaveLength(1)
  expect(history.attempts).toHaveLength(2)
  expect(history.attempts[0]).toEqual(attempt)
  expect(history.attempts[1]).toMatchObject({ id: 'legacy', replays: 1 })
})
