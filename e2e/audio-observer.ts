import type { Page } from '@playwright/test'

type Voice = { time: number; rate: number; peak: number }
declare global {
  interface Window { observedVoices: Voice[]; observedStops: number[] }
}

export async function observeAudio(page: Page) {
  await page.addInitScript(() => {
    window.observedVoices = []
    window.observedStops = []
    const instrumentVoices = new WeakSet<AudioBufferSourceNode>()
    const { start, stop } = AudioBufferSourceNode.prototype
    AudioBufferSourceNode.prototype.start = function (time = 0, offset = 0, duration?: number) {
      // Ignore the short compatibility probes made by Tone's Web Audio adapter.
      if (this.buffer && this.buffer.duration > 0.3) {
        const samples = this.buffer.getChannelData(0).subarray(0, 16000)
        const peak = samples.reduce((maximum, sample) => Math.max(maximum, Math.abs(sample)), 0)
        instrumentVoices.add(this)
        window.observedVoices.push({ time, rate: this.playbackRate.value, peak })
      }
      if (duration === undefined) start.call(this, time, offset)
      else start.call(this, time, offset, duration)
    }
    AudioBufferSourceNode.prototype.stop = function (time = 0) {
      if (instrumentVoices.has(this)) window.observedStops.push(time)
      stop.call(this, time)
    }
  })
}
