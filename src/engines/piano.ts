import * as Tone from 'tone'
import { scheduleAudio, validateAudio, type AudioEvent, type PianoOutput } from './audio-plan'

const files = [{ midi: 21, name: 'A0' }, ...Array.from({ length: 7 }, (_, index) =>
  ['C', 'Ds', 'Fs', 'A'].map((name, step) => ({ midi: 24 + index * 12 + step * 3, name: name + (index + 1) }))
).flat(), { midi: 108, name: 'C8' }]

export type PianoStatus = 'idle' | 'loading' | 'ready' | 'error'
type Sample = { midi: number; buffer: Tone.ToneAudioBuffer }

export class PianoEngine {
  private samples: Sample[] = []
  private loading?: Promise<void>
  private output?: PianoOutput
  private gain?: Tone.Gain
  private revision = 0
  private status: PianoStatus = 'idle'
  private listeners = new Set<() => void>()
  private volume = 0.65

  getStatus = () => this.status
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private setStatus(status: PianoStatus) {
    this.status = status
    for (const listener of this.listeners) listener()
  }

  async prepare() {
    try {
      // Call from a gesture, before awaiting sample downloads.
      await Tone.start()
      if (this.samples.length) { this.setStatus('ready'); return }
      this.loading ??= this.load().finally(() => { this.loading = undefined })
      await this.loading
    } catch (error) {
      this.setStatus('error')
      throw error
    }
  }

  private async load() {
    this.setStatus('loading')
    const buffers = files.map(() => new Tone.ToneAudioBuffer())
    const results = await Promise.allSettled(files.map(async ({ midi, name }, index) => {
      const buffer = await buffers[index].load(`${import.meta.env.BASE_URL}piano/${name}.mp3`)
      return { midi, buffer }
    }))
    const samples = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
    if (samples.length !== files.length) {
      buffers.forEach(buffer => buffer.dispose())
      throw new Error('Não foi possível carregar todas as amostras do piano.')
    }
    this.gain = new Tone.Gain(this.volume).toDestination()
    this.samples = samples
    this.output = this.createOutput(this.gain, samples)
    this.setStatus('ready')
  }

  private createOutput(gain: Tone.Gain, samples: Sample[]): PianoOutput {
    const context = Tone.getContext()
    const voices = new Set<ReturnType<typeof context.createBufferSource>>()
    return {
      cancel: () => {
        for (const voice of voices) voice.stop(context.currentTime)
        voices.clear()
      },
      schedule: ({ notes, duration, velocity, releaseWithinDuration }, time) => {
        for (const midi of notes) {
          const sample = samples.reduce((best, current) =>
            Math.abs(current.midi - midi) < Math.abs(best.midi - midi) ? current : best)
          const voice = context.createBufferSource()
          const envelope = context.createGain()
          voice.buffer = sample.buffer.get() ?? null
          voice.playbackRate.value = 2 ** ((midi - sample.midi) / 12)
          const level = velocity / Math.sqrt(notes.length)
          envelope.gain.setValueAtTime(level, time)
          const end = time + duration
          if (releaseWithinDuration) {
            envelope.gain.setValueAtTime(level, end - Math.min(0.035, duration / 2))
            envelope.gain.linearRampToValueAtTime(0, end)
          } else {
            envelope.gain.setTargetAtTime(0, end, 0.05)
          }
          voice.connect(envelope)
          Tone.connect(envelope, gain)
          voice.onended = () => {
            voices.delete(voice)
            voice.disconnect()
            envelope.disconnect()
          }
          voice.start(time)
          voices.add(voice)
          voice.stop(releaseWithinDuration ? end : end + 0.3)
        }
      },
    }
  }

  setVolume(volume: number) {
    if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Volume inválido')
    this.volume = volume
    if (this.gain) this.gain.gain.rampTo(volume, 0.03)
  }

  async play(events: readonly AudioEvent[]) {
    validateAudio(events)
    this.stop()
    const request = this.revision
    await this.prepare()
    if (request !== this.revision || !this.output) return undefined
    const start = Tone.immediate() + 0.035
    scheduleAudio(this.output, events, start)
    const context = Tone.getContext().rawContext
    return {
      isCurrent: () => request === this.revision,
      elapsed: () => {
        // Use the output clock when supported so the frame follows the sound reaching the device.
        const timestamp = 'getOutputTimestamp' in context ? context.getOutputTimestamp() : undefined
        const time = timestamp?.contextTime && timestamp.performanceTime
          ? Math.min(Tone.immediate(), timestamp.contextTime + (performance.now() - timestamp.performanceTime) / 1000)
          : Tone.immediate()
        return time - start
      },
    }
  }

  stop() {
    this.revision++
    this.output?.cancel()
  }
}

export const pianoEngine = new PianoEngine()
