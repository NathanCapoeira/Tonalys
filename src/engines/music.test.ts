import { describe, expect, it } from 'vitest'
import { buildScale, describeInterval, frequencyToMidi, frequencyToNote, identifyDegree, midiToFrequency, midiToNote, parseNote, tonics, transpose, type ScaleName } from './music'

const scaleOffsets: Record<ScaleName, number[]> = {
  Maior: [0, 2, 4, 5, 7, 9, 11],
  'Menor natural': [0, 2, 3, 5, 7, 8, 10],
  'Menor harmônica': [0, 2, 3, 5, 7, 8, 11],
  'Menor melódica ascendente': [0, 2, 3, 5, 7, 9, 11],
  'Pentatônica maior': [0, 2, 4, 7, 9],
  'Pentatônica menor': [0, 3, 5, 7, 10],
  'Blues menor': [0, 3, 5, 6, 7, 10],
  Jônio: [0, 2, 4, 5, 7, 9, 11],
  Dórico: [0, 2, 3, 5, 7, 9, 10],
  Frígio: [0, 1, 3, 5, 7, 8, 10],
  Lídio: [0, 2, 4, 6, 7, 9, 11],
  Mixolídio: [0, 2, 4, 5, 7, 9, 10],
  Eólio: [0, 2, 3, 5, 7, 8, 10],
  Lócrio: [0, 1, 3, 5, 6, 8, 10],
  Cromática: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
}

describe('Escalas e tonalidades', () => {
  for (const tonic of tonics) {
    for (const [scale, offsets] of Object.entries(scaleOffsets)) {
      it(`${tonic} ${scale}`, () => {
        const root = parseNote(tonic + '4')
        const notes = buildScale(root.name, scale as ScaleName)
        expect(notes.map(note => note.midi - root.midi)).toEqual(offsets)
        expect(new Set(notes.map(note => note.degree)).size).toBe(notes.length)
        if (notes.length === 7) expect(new Set(notes.map(note => note.name[0])).size).toBe(7)
      })
    }
  }
})

it('faz round trip nas 128 alturas MIDI e mantém a afinação de referência', () => {
  for (let midi = 0; midi <= 127; midi++) {
    expect(midiToNote(midi).midi).toBe(midi)
    expect(frequencyToMidi(midiToFrequency(midi))).toBeCloseTo(midi, 9)
  }
  expect(midiToFrequency(69)).toBe(440)
  expect(frequencyToNote(441).name).toBe('A4')
  expect(midiToFrequency(21)).toBe(27.5)
  expect(midiToFrequency(108)).toBeCloseTo(4186.009, 3)
  expect(() => frequencyToMidi(0)).toThrow()
  expect(() => midiToNote(128)).toThrow()
})

it('preserva grafias com acidentes e a oitava escrita', () => {
  expect(parseNote('B♯3')).toMatchObject({ octave: 3, midi: 60 })
  expect(parseNote('C♭4')).toMatchObject({ octave: 4, midi: 59 })
  expect(midiToNote(61, 'flat').name).toBe('Db4')
  expect(transpose('D#4', '3M').name).toBe('F##4')
  expect(buildScale('Gb4', 'Maior').map(note => note.pitchClass)).toEqual(['Gb','Ab','Bb','Cb','Db','Eb','F'])
  expect(buildScale('C#4', 'Maior').map(note => note.pitchClass)).toEqual(['C#','D#','E#','F#','G#','A#','B#'])
})

it('distingue graus de posições e identifica intervalos compostos descendentes', () => {
  expect(identifyDegree('C4', 'G5', 'Pentatônica maior')).toMatchObject({ degree: '5', position: 4 })
  expect(identifyDegree('C4', 'F#4', 'Blues menor')).toMatchObject({ degree: '♭5', name: 'Gb4' })
  expect(describeInterval('C5', 'Ab3')).toEqual({ notation: '-10M', semitones: -16, direction: -1 })
  expect(describeInterval('C4', 'D5')).toMatchObject({ notation: '9M', semitones: 14, direction: 1 })
  expect(transpose('C5', '-10M').name).toBe('Ab3')
})
