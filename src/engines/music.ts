import { Interval, Note } from '@tonaljs/tonal'

export const pitchClasses = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const tonics = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B', 'Cb'] as const
export const piano = { min: 21, max: 108 }
export const isPianoNote = (midi: number) => Number.isInteger(midi) && midi >= piano.min && midi <= piano.max

export function midiToFrequency(midi: number) {
  if (!Number.isFinite(midi)) throw new RangeError('Altura MIDI inválida')
  return 440 * 2 ** ((midi - 69) / 12)
}

export function frequencyToMidi(hz: number) {
  if (!Number.isFinite(hz) || hz <= 0) throw new RangeError('Frequência inválida')
  return 69 + 12 * (Math.log2(hz) - Math.log2(440))
}

export function parseNote(name: string) {
  const note = Note.get(name.replaceAll('♯', '#').replaceAll('♭', 'b'))
  if (note.empty || note.midi === null || note.oct === undefined) throw new RangeError('Nota fora da faixa MIDI ou sem oitava')
  return { name: note.name, pitchClass: note.pc, chroma: note.chroma, octave: note.oct, midi: note.midi, frequency: midiToFrequency(note.midi) }
}

export function midiToNote(midi: number, spelling: 'sharp' | 'flat' = 'sharp') {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new RangeError('Nota fora da faixa MIDI')
  return parseNote(spelling === 'sharp' ? Note.fromMidiSharps(midi) : Note.fromMidi(midi))
}

export function frequencyToNote(hz: number, spelling: 'sharp' | 'flat' = 'sharp') {
  return midiToNote(Math.round(frequencyToMidi(hz)), spelling)
}

export function transpose(name: string, interval: string) {
  return parseNote(Note.transpose(parseNote(name).name, interval))
}

const major = ['1P', '2M', '3M', '4P', '5P', '6M', '7M']
const minor = ['1P', '2M', '3m', '4P', '5P', '6m', '7m']
export const scales = {
  'Maior': major,
  'Menor natural': minor,
  'Menor harmônica': ['1P', '2M', '3m', '4P', '5P', '6m', '7M'],
  'Menor melódica ascendente': ['1P', '2M', '3m', '4P', '5P', '6M', '7M'],
  'Pentatônica maior': ['1P', '2M', '3M', '5P', '6M'],
  'Pentatônica menor': ['1P', '3m', '4P', '5P', '7m'],
  'Blues menor': ['1P', '3m', '4P', '5d', '5P', '7m'],
  'Jônio': major,
  'Dórico': ['1P', '2M', '3m', '4P', '5P', '6M', '7m'],
  'Frígio': ['1P', '2m', '3m', '4P', '5P', '6m', '7m'],
  'Lídio': ['1P', '2M', '3M', '4A', '5P', '6M', '7M'],
  'Mixolídio': ['1P', '2M', '3M', '4P', '5P', '6M', '7m'],
  'Eólio': minor,
  'Lócrio': ['1P', '2m', '3m', '4P', '5d', '6m', '7m'],
  'Cromática': ['1P', '2m', '2M', '3m', '3M', '4P', '4A', '5P', '6m', '6M', '7m', '7M'],
} as const
export type ScaleName = keyof typeof scales

export function intervalDegree(interval: string) {
  const { num, alt, empty } = Interval.get(interval)
  if (empty) throw new RangeError('Intervalo inválido')
  return (alt < 0 ? '♭'.repeat(-alt) : '♯'.repeat(alt)) + Math.abs(num)
}

export function buildScale(tonic: string, scale: ScaleName) {
  return scales[scale].map((interval, index) => ({
    ...transpose(tonic, interval),
    interval,
    degree: intervalDegree(interval),
    position: index + 1,
  }))
}

export function identifyDegree(tonic: string, name: string, scale: ScaleName) {
  const note = parseNote(name)
  return buildScale(tonic, scale).find(candidate => candidate.chroma === note.chroma)
}

export function describeInterval(from: string, to: string) {
  const first = parseNote(from)
  const second = parseNote(to)
  const semitones = second.midi - first.midi
  return { notation: Note.distance(first.name, second.name), semitones, direction: Math.sign(semitones) }
}
