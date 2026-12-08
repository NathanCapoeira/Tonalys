import { sequence, type AudioEvent, type PerformanceEvent } from './audio-plan'
import { intervalExercise, pick, type Choice, type IntervalOptions, type Random } from './exercises'
import { buildScale, isPianoNote, midiToNote, parseNote, pitchClasses, transpose, type ScaleName } from './music'
import { planTonalContext, type ContextFrequency, type ScaleDirection, type TonalTiming } from './tonal-context'

export const modalities = {
  note: { name: 'Nota misteriosa', skill: 'Percepção tonal', goal: 'Reconheça um grau depois de ouvir o contexto tonal.' },
  interval: { name: 'Reconhecimento de intervalos', skill: 'Percepção intervalar', goal: 'Identifique a distância entre duas alturas.' },
  memory: { name: 'Memória melódica', skill: 'Memória melódica', goal: 'Toque de volta as alturas na mesma ordem.' },
  intruder: { name: 'Nota intrusa', skill: 'Percepção cromática', goal: 'Identifique a única posição fora da escala escolhida.' },
  chord: { name: 'Reconhecimento de acordes', skill: 'Percepção harmônica', goal: 'Distinga a qualidade da tríade pela sonoridade.' },
  tonic: { name: 'Encontre a tônica', skill: 'Percepção tonal', goal: 'Ouça a resolução e encontre o centro tonal.' },
} as const

export type Modality = keyof typeof modalities
type Range = { low: number; high: number }
export interface TrainingRound {
  kind: Modality
  skill: string
  mode: 'choice' | 'piano' | 'melody'
  choices: Choice[]
  correct: string
  question: PerformanceEvent[]
  full?: PerformanceEvent[]
  scale?: PerformanceEvent[]
  tonic?: PerformanceEvent[]
  contextKey?: string
  expectedNotes: number[]
  feedback: string
  comparison: Record<string, AudioEvent[]>
  keyboard: Range
  settings: Record<string, unknown>
}

export const performance = (events: readonly AudioEvent[], phase: PerformanceEvent['phase'] = 'playingMystery'): PerformanceEvent[] =>
  events.map(event => ({ ...event, phase, releaseWithinDuration: true }))

export const chromaOf = (note: number) => ((note % 12) + 12) % 12
const fullPiano = { low: 21, high: 108 }
const range = (notes: readonly number[]) => ({ low: Math.min(...notes), high: Math.max(...notes) })

export interface Tonality { tonic: string; scale: ScaleName; octave: number }
export interface ContextOptions extends Tonality {
  degrees: readonly string[]
  octaveMode: 'fixed' | 'variable'
  answer: 'name' | 'degree' | 'piano'
  frequency: ContextFrequency
  direction: ScaleDirection
  timing: TonalTiming
  knownNote?: string
}

export function tonalMystery(options: ContextOptions, includeFirstScale: boolean, random: Random = Math.random): TrainingRound {
  const { tonic, scale, octave, degrees, octaveMode, answer, frequency, direction, timing, knownNote } = options
  const reference = buildScale(tonic + octave, scale)
  const octaves = octaveMode === 'fixed' ? [octave] : [octave - 1, octave, octave + 1]
  const candidates = octaves.flatMap(value => buildScale(tonic + value, scale))
    .filter(note => isPianoNote(note.midi) && degrees.includes(note.degree))
  const alternatives = reference.filter(note => degrees.includes(note.degree))
  if (alternatives.length < 2) throw new RangeError('Selecione pelo menos dois graus possíveis.')
  const target = pick(candidates, random)
  const plan = planTonalContext(tonic + octave, scale, target.midi, direction, timing, frequency === 'known' ? knownNote : undefined)
  const withScale = frequency === 'always' || frequency === 'first' && includeFirstScale
  const id = (note: typeof target) => answer === 'degree' ? note.degree : String(note.chroma)
  return {
    kind: 'note', skill: `nota/${scale}/${answer}`, mode: answer === 'piano' ? 'piano' : 'choice',
    choices: alternatives.map(note => ({ id: id(note), label: answer === 'degree' ? note.degree : note.pitchClass })),
    correct: id(target), expectedNotes: [target.midi],
    question: plan.compose(withScale), full: plan.compose(true), scale: plan.scale, tonic: plan.tonic,
    contextKey: JSON.stringify([tonic, scale, octave]), feedback: `${target.name} · grau ${target.degree} em ${tonic} (${scale}).`,
    comparison: Object.fromEntries(alternatives.map(alternative => {
      const note = candidates.find(value => value.octave === target.octave && value.degree === alternative.degree) ?? alternative
      return [id(note), sequence([note.midi], { duration: timing.mysteryDuration / 1000 })]
    })),
    keyboard: range([...plan.scale.flatMap(event => event.notes), ...plan.tonic.flatMap(event => event.notes), ...candidates.map(note => note.midi)]),
    settings: { ...options },
  }
}

export function intervalRound(options: IntervalOptions, random: Random = Math.random): TrainingRound {
  const exercise = intervalExercise(options, random)
  return {
    kind: 'interval', skill: exercise.skill, mode: 'choice', choices: exercise.choices, correct: exercise.correct.id,
    question: performance(exercise.question), expectedNotes: exercise.question.flatMap(event => event.notes),
    feedback: exercise.feedback, comparison: exercise.comparison,
    keyboard: options.start ? range(Object.values(exercise.comparison).flatMap(plan => plan.flatMap(event => event.notes))) : fullPiano,
    settings: { ...options },
  }
}

export function melodicMemory(options: Tonality & { length: number }, random: Random = Math.random): TrainingRound {
  if (!Number.isInteger(options.length) || options.length < 2 || options.length > 8) throw new RangeError('Use de 2 a 8 notas.')
  const pool = buildScale(options.tonic + options.octave, options.scale).map(note => note.midi).filter(isPianoNote)
  const notes = Array.from({ length: options.length }, () => pick(pool, random))
  return {
    kind: 'memory', skill: `memória/${options.length}`, mode: 'melody', choices: [], correct: notes.join(','),
    question: performance(sequence(notes, { step: 0.47 })), expectedNotes: notes,
    feedback: 'A correção compara cada posição pela altura e pela ordem.', comparison: {},
    keyboard: range(pool), settings: { ...options },
  }
}

export function intruderNote(options: Tonality, random: Random = Math.random): TrainingRound {
  const notes = buildScale(options.tonic + options.octave, options.scale)
  const start = notes[0].midi
  const scaleNotes = notes.map(note => note.midi).filter(isPianoNote)
  const classes = new Set(notes.map(note => note.chroma))
  const outsiders = Array.from({ length: 12 }, (_, index) => start + index)
    .filter(note => isPianoNote(note) && !classes.has(chromaOf(note)))
  if (!outsiders.length) throw new RangeError('Esta escala não tem notas externas disponíveis para o exercício.')
  const position = pick([0, 1, 2, 3, 4, 5], random)
  const outsider = pick(outsiders, random)
  const phrase = Array.from({ length: 6 }, (_, index) => index === position ? outsider : pick(scaleNotes, random))
  const question = sequence(phrase, { step: 0.52 })
  return {
    kind: 'intruder', skill: `cromática/${options.scale}`, mode: 'choice',
    choices: phrase.map((_, index) => ({ id: String(index), label: String(index + 1) })),
    correct: String(position), question: performance(question), expectedNotes: [outsider],
    feedback: `${midiToNote(outsider, options.tonic.includes('b') ? 'flat' : 'sharp').name}, na posição ${position + 1}, está fora de ${options.tonic} (${options.scale}).`,
    comparison: Object.fromEntries(phrase.map((note, index) => [String(index), sequence([note])])),
    keyboard: range([...scaleNotes, ...outsiders]), settings: { ...options },
  }
}

export const chordQualities = {
  major: { label: 'Maior', intervals: ['1P', '3M', '5P'] },
  minor: { label: 'Menor', intervals: ['1P', '3m', '5P'] },
  diminished: { label: 'Diminuta', intervals: ['1P', '3m', '5d'] },
  augmented: { label: 'Aumentada', intervals: ['1P', '3M', '5A'] },
} as const
export type ChordQuality = keyof typeof chordQualities
export interface ChordOptions { root?: string; arpeggiated: boolean; qualities: readonly ChordQuality[] }

export function chordRound(options: ChordOptions, random: Random = Math.random): TrainingRound {
  const choices = [...new Set(options.qualities)]
  if (choices.length < 2) throw new RangeError('Selecione pelo menos duas qualidades.')
  const notes = (root: string, quality: ChordQuality) => chordQualities[quality].intervals.map(interval => transpose(root, interval))
  const roots = options.root ? [parseNote(options.root)] : Array.from({ length: 37 }, (_, index) => midiToNote(48 + index))
  const available = roots.filter(root => choices.every(quality => notes(root.name, quality).every(note => isPianoNote(note.midi))))
  const root = pick(available, random)
  const correct = pick(choices, random)
  const triad = notes(root.name, correct)
  const makeAudio = (quality: ChordQuality) => sequence(notes(root.name, quality).map(note => note.midi), {
    together: !options.arpeggiated, duration: options.arpeggiated ? 0.38 : 0.8,
  })
  return {
    kind: 'chord', skill: `acorde/${options.arpeggiated ? 'arpejo' : 'simultâneo'}`, mode: 'choice',
    choices: choices.map(id => ({ id, label: chordQualities[id].label })), correct,
    question: performance(makeAudio(correct)), expectedNotes: triad.map(note => note.midi),
    feedback: `Tríade ${chordQualities[correct].label.toLowerCase()} em posição fundamental: ${triad.map(note => note.name).join(' – ')}.`,
    comparison: Object.fromEntries(choices.map(quality => [quality, makeAudio(quality)])),
    keyboard: options.root ? range(choices.flatMap(quality => notes(root.name, quality).map(note => note.midi))) : { low: 48, high: 92 },
    settings: { ...options, position: 'fundamental' },
  }
}

export type TonicMode = 'major' | 'minor' | 'mixed'
export type TonicModel = 'cadence' | 'melody' | 'scale'

export function findTonic({ mode, model }: { mode: TonicMode; model: TonicModel }, random: Random = Math.random): TrainingRound {
  const minor = mode === 'minor' || mode === 'mixed' && pick([false, true], random)
  const tonic = pick(pitchClasses, random)
  const root = tonic + '4'
  const scale = minor ? 'Menor harmônica' : 'Maior'
  const notes = buildScale(root, scale).map(note => note.midi)
  const chord = (intervals: string[]) => intervals.map(interval => transpose(root, interval).midi)
  const musicalContext = model === 'melody' ? sequence([notes[2], notes[4], notes[3], notes[1], notes[6]], { step: 0.34, duration: 0.29 })
    : model === 'scale' ? sequence([notes[0] + 12, ...notes.slice(1).reverse(), notes[0]], { step: 0.3, duration: 0.26 })
    : sequence(chord(['4P', minor ? '6m' : '6M', '8P']), { together: true, duration: 0.45 })
  const after = musicalContext.at(-1)!.offset + musicalContext.at(-1)!.duration + 0.16
  const dominant = chord(['-4P', '7M', '9M', '11P'])
  const resolution = chord(['1P', minor ? '3m' : '3M', '5P', '8P'])
  const context = [...musicalContext,
    { notes: dominant, offset: after, duration: 0.62, velocity: 0.65 },
    { notes: resolution, offset: after + 0.72, duration: 0.95, velocity: 0.72 },
  ]
  const correct = String(chromaOf(notes[0]))
  const modelName = { cadence: 'cadência', melody: 'melodia', scale: 'escala' }[model]
  return {
    kind: 'tonic', skill: `tônica/${mode}/${model}`, mode: 'piano',
    choices: pitchClasses.map((label, index) => ({ id: String(index), label })), correct,
    question: performance(context), expectedNotes: [notes[0]],
    feedback: `${tonic} ${minor ? 'menor' : 'maior'} · tônica ${root}. A sétima da escala resolve na tônica na cadência V7–${minor ? 'i' : 'I'}.`,
    comparison: Object.fromEntries(pitchClasses.map((_, index) => [String(index), sequence([60 + index])])),
    keyboard: { low: 48, high: 88 }, settings: { mode, model, modelName, tonic, scale },
  }
}

export function evaluateRound(round: TrainingRound, answer: string | number | readonly number[]) {
  const id = typeof answer === 'number'
    ? (round.mode === 'piano' && isPianoNote(answer) ? String(chromaOf(answer)) : '')
    : typeof answer === 'string'
      ? (round.mode === 'choice' && round.choices.some(choice => choice.id === answer) ? answer : '')
      : round.mode === 'melody' && answer.every(isPianoNote) ? answer.join(',') : ''
  return { answer: id, expected: round.correct, correct: id === round.correct }
}
