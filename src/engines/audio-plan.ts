import { isPianoNote } from './music'

export interface AudioEvent {
  readonly notes: readonly number[]
  readonly offset: number
  readonly duration: number
  readonly velocity: number
}

export function sequence(notes: readonly number[], { step = 0.42, duration = 0.36, velocity = 0.72, together = false } = {}): AudioEvent[] {
  if (!Number.isFinite(step) || step < 0) throw new RangeError('Passo inválido')
  return together
    ? [{ notes, offset: 0, duration, velocity }]
    : notes.map((note, index) => ({ notes: [note], offset: step * index, duration, velocity }))
}

export function validateAudio(events: readonly AudioEvent[]) {
  if (!events.length || events.some(({ notes, offset, duration, velocity }) =>
    !notes.length || !notes.every(isPianoNote) || new Set(notes).size !== notes.length ||
    !Number.isFinite(offset) || offset < 0 || !Number.isFinite(duration) || duration <= 0 ||
    !Number.isFinite(velocity) || velocity <= 0 || velocity > 1
  )) throw new RangeError('Sequência inválida para o piano (A0–C8)')
}

export interface PianoOutput {
  schedule(event: AudioEvent, time: number): void
  cancel(): void
}

export function scheduleAudio(output: PianoOutput, events: readonly AudioEvent[], start: number) {
  validateAudio(events)
  output.cancel()
  try {
    for (const event of events) output.schedule(event, start + event.offset)
  } catch (error) {
    output.cancel()
    throw error
  }
}
