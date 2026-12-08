import { expect, test, type Page } from '@playwright/test'

type Voice = { time: number; rate: number; peak: number }
declare global {
  interface Window { observedVoices: Voice[]; observedStops: number[] }
}

async function observeAudio(page: Page) {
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

test('calcula grafia, toca acordes reais simultâneos e cancela vozes', async ({ page }) => {
  await observeAudio(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Laboratório musical' })).toBeVisible()
  await page.getByLabel('Tonalidade').selectOption('Gb')
  await expect(page.getByRole('button', { name: 'Tocar Cb5, grau 4' })).toBeVisible()
  await page.getByRole('button', { name: 'Ouvir acorde' }).click()
  await expect(page.getByText('Piano pronto', { exact: true }).last()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(3)
  const voices = await page.evaluate(() => window.observedVoices)
  expect(new Set(voices.map(voice => voice.time)).size).toBe(1)
  expect(voices.map(voice => voice.rate)).toEqual([1, expect.closeTo(2 ** (1 / 12)), expect.closeTo(2 ** (1 / 12))])
  expect(voices.every(voice => voice.peak > 0.01)).toBe(true)
  await page.getByRole('button', { name: 'Parar reprodução' }).click()
  const stops = await page.evaluate(() => window.observedStops)
  expect(stops).toHaveLength(6)
  expect(stops[3]).toBeLessThan(stops[0])
})

test('gera, reproduz, corrige e preserva tentativa após recarregar', async ({ page }) => {
  await observeAudio(page)
  await page.goto('/#training')
  await page.getByRole('button', { name: 'Novo exercício' }).click()
  const choices = page.getByRole('group', { name: 'Respostas' })
  await expect(choices.getByRole('button').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Ouvir pergunta' }).click()
  await expect(choices.getByRole('button').first()).toBeEnabled()
  await page.getByRole('button', { name: 'Repetir pergunta' }).click()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(2)
  await choices.getByRole('button').first().click()
  await expect(page.getByRole('button', { name: 'Ouvir resposta correta' })).toBeVisible()
  await page.getByRole('link', { name: 'Histórico' }).click()
  await expect(page.getByText('Tentativas', { exact: true }).locator('..').getByText('1', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Precisão por habilidade' })).toBeVisible()
  await expect(page.getByText('Tentativas', { exact: true }).locator('..').getByText('1', { exact: true })).toBeVisible()
  await expect(page.getByText('Repetições', { exact: true }).locator('..').getByText('1', { exact: true })).toBeVisible()
})

test.describe('sem service worker', () => {
  test.use({ serviceWorkers: 'block' })

  test('recupera falha no download e permite tentar novamente', async ({ page }) => {
    const sample = '**/piano/A0.mp3'
    await page.route(sample, route => route.abort())
    await page.goto('/')
    await page.getByRole('button', { name: 'Ativar áudio' }).click()
    await expect(page.getByRole('alert')).toContainText('Falha ao carregar o piano')
    await page.unroute(sample)
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await expect(page.getByText('Piano pronto', { exact: true }).last()).toBeVisible()
  })

})

test('reabre offline em tela móvel e reproduz amostras pré-cacheadas', async ({ page, context }) => {
  await observeAudio(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: 'Tecla C4', exact: true }).click()
  await expect(page.getByText('Piano pronto', { exact: true }).last()).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(1)
  expect(await page.evaluate(() => window.observedVoices[0].peak)).toBeGreaterThan(0.01)
})

test('exercita intervalos harmônicos e compara a alternativa escolhida', async ({ page }) => {
  await observeAudio(page)
  await page.goto('/#training')
  await page.getByLabel('Modalidade').selectOption('interval')
  await page.getByLabel('Nota inicial').fill('C4')
  await page.getByLabel('Direção').selectOption('harmonic')
  const options = page.getByRole('group', { name: 'Intervalos possíveis' }).getByRole('checkbox')
  for (const checkbox of (await options.all()).slice(2)) await checkbox.uncheck()
  await page.getByRole('button', { name: 'Novo exercício' }).click()
  await page.getByRole('button', { name: 'Ouvir pergunta' }).click()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(2)
  const question = await page.evaluate(() => window.observedVoices)
  expect(question[0].time).toBe(question[1].time)
  const wrongAnswer = question[1].rate > 1 ? '2ª maior' : '2ª menor'
  await page.getByRole('button', { name: wrongAnswer, exact: true }).click()
  await expect(page.getByText('Resposta incorreta')).toBeVisible()
  await page.getByRole('button', { name: 'Ouvir resposta correta' }).click()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(4)
  expect(await page.evaluate(() => window.observedVoices.slice(2).map(voice => voice.rate))).toEqual(question.map(voice => voice.rate))
  await page.getByRole('button', { name: 'Ouvir sua resposta' }).click()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(6)
  expect(await page.evaluate(() => window.observedVoices[5].rate)).not.toBe(question[1].rate)
})
