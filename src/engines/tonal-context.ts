import { sequence, validateAudio, type AudioEvent, type PerformanceEvent } from './audio-plan'
import { buildScale, isPianoNote, parseNote, type ScaleName } from './music'

export type ScaleDirection = 'ascending' | 'descending' | 'both'
export type ContextFrequency = 'always' | 'first' | 'manual' | 'tonic' | 'known'
export const defaultTiming = {
  step: 400, scaleDuration: 350, afterScale: 450,
  tonicDuration: 450, tonicGap: 150, beforeMystery: 450, mysteryDuration: 900, repeats: 2,
}
export type TonalTiming = typeof defaultTiming

export function planTonalContext(tonic: string, scale: ScaleName, target: number, direction: ScaleDirection, timing: TonalTiming, knownNote?: string) {
  const notes = buildScale(tonic, scale).map(note => note.midi)
  const root = notes[0]
  const upward = [...notes, root + 12]
  const downward = [...upward].reverse()
  const scaleNotes = direction === 'ascending' ? upward : direction === 'descending' ? downward : [...upward, ...downward.slice(1)]
  const reference = knownNote === undefined ? root : parseNote(knownNote).midi
  if (![...scaleNotes, reference, target].every(isPianoNote)) throw new RangeError('O contexto deve caber na extensão do piano.')
  if (Object.values(timing).some(value => !Number.isFinite(value) || value < 0) ||
    timing.step <= 0 || timing.scaleDuration <= 0 || timing.scaleDuration > timing.step ||
    timing.tonicDuration <= 0 || timing.mysteryDuration <= 0 ||
    !Number.isInteger(timing.repeats) || timing.repeats < 1 || timing.repeats > 6) {
    throw new RangeError('Use durações positivas e uma duração de escala menor ou igual ao passo.')
  }

  const tagged = (events: AudioEvent[], phase: PerformanceEvent['phase']): PerformanceEvent[] =>
    events.map(event => ({ ...event, phase, releaseWithinDuration: true }))
  const scalePlan = tagged(sequence(scaleNotes, { step: timing.step / 1000, duration: timing.scaleDuration / 1000 }), 'playingScale')
  const tonicPlan = tagged(sequence(Array.from({ length: timing.repeats }, () => reference), {
    step: (timing.tonicDuration + timing.tonicGap) / 1000, duration: timing.tonicDuration / 1000,
  }), 'playingTonic')
  const mystery = tagged(sequence([target], { duration: timing.mysteryDuration / 1000 }), 'playingMystery')
  const end = (plan: PerformanceEvent[]) => plan.length ? plan.at(-1)!.offset + plan.at(-1)!.duration : 0
  const offset = (plan: PerformanceEvent[], seconds: number) => plan.map(event => ({ ...event, offset: event.offset + seconds }))
  const compose = (includeScale: boolean) => {
    const tonicStart = includeScale ? end(scalePlan) + timing.afterScale / 1000 : 0
    const events = [
      ...(includeScale ? scalePlan : []), ...offset(tonicPlan, tonicStart),
      ...offset(mystery, tonicStart + end(tonicPlan) + timing.beforeMystery / 1000),
    ]
    validateAudio(events)
    return events
  }
  return { scale: scalePlan, tonic: tonicPlan, mystery, compose }
}
