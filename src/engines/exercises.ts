import { Note } from '@tonaljs/tonal'
import { sequence, type AudioEvent } from './audio-plan'
import { buildScale, describeInterval, isPianoNote, midiToNote, parseNote, transpose, type ScaleName } from './music'

export type Direction = 'ascending' | 'descending' | 'harmonic'
export interface Choice { id: string; label: string }
export interface Exercise {
  kind: 'note' | 'interval'
  skill: string
  choices: Choice[]
  correct: Choice
  reference: AudioEvent[]
  question: AudioEvent[]
  feedback: string
  comparison: Record<string, AudioEvent[]>
}
export type Random = () => number

export function seededRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

export function pick<T>(items: readonly T[], random: Random): T {
  if (!items.length) throw new RangeError('Nenhuma opção disponível')
  const value = random()
  if (!(value >= 0 && value < 1)) throw new RangeError('Valor aleatório fora de [0, 1)')
  return items[Math.floor(value * items.length)]
}

export interface MysteryOptions {
  tonic: string
  scale: ScaleName
  octave: number
  reference: 'tonic' | 'known' | 'scale'
  knownNote?: string
  candidates?: readonly number[]
  answer: 'name' | 'degree'
}

export function mysteryNote(options: MysteryOptions, random: Random = Math.random): Exercise {
  const { tonic, scale, octave, reference, knownNote, candidates, answer } = options
  const notes = buildScale(tonic + octave, scale)
  const eligible = notes.filter(note => isPianoNote(note.midi) && (!candidates || candidates.includes(note.midi)))
  if (eligible.length < 2) throw new RangeError('Selecione pelo menos duas notas possíveis')
  const target = pick(eligible, random)
  const id = (note: typeof target) => answer === 'degree' ? note.degree : String(note.chroma)
  const choice = (note: typeof target) => ({ id: id(note), label: answer === 'degree' ? note.degree : note.pitchClass })
  const referenceNotes = reference === 'scale' ? notes.map(note => note.midi)
    : [reference === 'known' ? parseNote(knownNote ?? '').midi : notes[0].midi]
  if (!referenceNotes.every(isPianoNote)) throw new RangeError('Referência fora da extensão do piano')
  return {
    kind: 'note', skill: `nota/${scale}/${answer}`, choices: eligible.map(choice), correct: choice(target),
    reference: sequence(referenceNotes), question: sequence([target.midi]),
    feedback: `${target.name} · grau ${target.degree} em ${tonic} ${scale.toLowerCase()}`,
    comparison: Object.fromEntries(eligible.map(note => [id(note), sequence([note.midi])])),
  }
}

export const intervalOptions = {
  '2m': '2ª menor', '2M': '2ª maior', '3m': '3ª menor', '3M': '3ª maior',
  '4P': '4ª justa', '4A': 'Trítono', '5P': '5ª justa', '6m': '6ª menor',
  '6M': '6ª maior', '7m': '7ª menor', '7M': '7ª maior', '8P': '8ª justa', '9M': '9ª maior',
} as const
export type IntervalName = keyof typeof intervalOptions
export interface IntervalOptions { start?: string; intervals: readonly IntervalName[]; direction: Direction }

export function intervalExercise({ start, intervals, direction }: IntervalOptions, random: Random = Math.random): Exercise {
  const unique = [...new Set(intervals)]
  if (unique.length < 2) throw new RangeError('Selecione pelo menos dois intervalos')
  const end = (root: string, interval: IntervalName) => transpose(root, (direction === 'descending' ? '-' : '') + interval)
  const roots = start ? [parseNote(start)] : Array.from({ length: 88 }, (_, index) => midiToNote(index + 21))
  const available = roots.filter(root => isPianoNote(root.midi) && unique.every(interval => {
    try { return isPianoNote(end(root.name, interval).midi) } catch { return false }
  }))
  const root = start ? available[0] : pick(available, random)
  if (!root) throw new RangeError('Os intervalos precisam caber na extensão do piano')
  const target = pick(unique, random)
  const destination = end(root.name, target)
  const choice = (interval: IntervalName) => ({ id: interval, label: intervalOptions[interval] })
  const audio = (interval: IntervalName) => sequence([root.midi, end(root.name, interval).midi], { step: 0.58, duration: 0.48, together: direction === 'harmonic' })
  return {
    kind: 'interval', skill: `intervalo/${direction}`, choices: unique.map(choice), correct: choice(target),
    question: audio(target), reference: [],
    comparison: Object.fromEntries(unique.map(interval => [interval, audio(interval)])),
    feedback: `${root.name} → ${destination.name} · ${intervalOptions[target]} · ${Math.abs(describeInterval(root.name, destination.name).semitones)} semitons`,
  }
}

export function evaluate(exercise: Exercise, answer: string, acceptEnharmonic = true) {
  let id = answer
  if (exercise.kind === 'note' && exercise.skill.endsWith('/name')) {
    const note = Note.get(answer.trim().replaceAll('♯', '#').replaceAll('♭', 'b'))
    if (!note.empty) {
      id = acceptEnharmonic ? String(note.chroma)
        : exercise.choices.find(choice => choice.label === note.pc)?.id ?? ''
    }
  }
  return { correct: exercise.correct.id === id, answer: id, expected: exercise.correct.id }
}
