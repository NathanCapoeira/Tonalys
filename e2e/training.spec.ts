import { expect, test, type Page } from '@playwright/test'
import { observeAudio } from './audio-observer'

type KeyboardFrame = { phase: string; keys: string[]; time: number }
declare global { interface Window { keyboardFrames: KeyboardFrame[] } }

async function training(page: Page, kind: string, seed = 0) {
  await observeAudio(page)
  await page.goto('/#training')
  await page.getByLabel('Modalidade').selectOption(kind)
  await page.evaluate(value => { Math.random = () => value }, seed)
}

const phase = (page: Page, state: string) => page.locator(`[data-phase="${state}"]`)
const generate = (page: Page) => page.getByRole('button', { name: 'Novo exercício' }).click()
const question = (page: Page) => page.getByRole('button', { name: 'Ouvir pergunta', exact: true }).click()

test('sincroniza a escala e as duas tônicas com o piano e oculta a nota misteriosa', async ({ page }) => {
  await training(page, 'note')
  await generate(page)
  await page.evaluate(() => {
    window.keyboardFrames = []
    let previous = ''
    const observer = new MutationObserver(() => {
      const phase = document.querySelector<HTMLElement>('[data-phase]')?.dataset.phase
      if (!phase) return
      const keys = Array.from(document.querySelectorAll('.key.lit')).map(key => key.getAttribute('aria-label') ?? '')
      const fingerprint = JSON.stringify([phase, keys])
      if (fingerprint === previous) return
      previous = fingerprint
      window.keyboardFrames.push({ phase, keys, time: performance.now() })
    })
    observer.observe(document.querySelector('.training-layout')!, {
      subtree: true, attributes: true, attributeFilter: ['class', 'data-phase'],
    })
  })
  await question(page)
  await expect(phase(page, 'playingScale')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Respostas' }).getByRole('button', { name: 'C', exact: true })).toBeDisabled()
  await expect(phase(page, 'playingMystery')).toBeVisible({ timeout: 7500 })
  await expect(page.locator('.key.lit')).toHaveCount(0)
  await expect(page.locator('.key[aria-label*="resposta correta"]')).toHaveCount(0)
  await expect(phase(page, 'awaitingAnswer')).toBeVisible()
  const { keyboardFrames, observedVoices, observedStops } = await page.evaluate(() => ({ keyboardFrames: window.keyboardFrames, observedVoices: window.observedVoices, observedStops: window.observedStops }))
  expect(observedVoices).toHaveLength(11)
  expect(observedVoices.map(voice => Math.round((voice.time - observedVoices[0].time) * 1000)))
    .toEqual([0, 400, 800, 1200, 1600, 2000, 2400, 2800, 3600, 4200, 5100])
  expect(observedStops.map((end, index) => Math.round((end - observedVoices[index].time) * 1000)))
    .toEqual([...Array(8).fill(350), 450, 450, 900])
  const scale = keyboardFrames.filter(frame => frame.phase === 'playingScale' && frame.keys.length)
  expect(scale.map(frame => frame.keys)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].map(note => [`Tecla ${note}`]))
  for (const [index, frame] of scale.entries()) {
    expect(Math.abs((frame.time - scale[0].time) - index * 400)).toBeLessThan(150)
  }
  const tonics = keyboardFrames.filter(frame => frame.phase === 'playingTonic' && frame.keys.length)
  expect(tonics.map(frame => frame.keys)).toEqual([['Tecla C4'], ['Tecla C4']])
  expect(keyboardFrames.some(frame => frame.phase === 'playingTonic' && !frame.keys.length && frame.time > tonics[0].time && frame.time < tonics[1].time)).toBeTruthy()
  expect(keyboardFrames.filter(frame => frame.phase === 'playingMystery').every(frame => !frame.keys.length)).toBeTruthy()
})

test('cancela destaques, bloqueia resposta antecipada e aceita a oitava equivalente sem tocá-la', async ({ page }) => {
  await training(page, 'note')
  await page.getByText('Configurações de nota misteriosa', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Resposta', exact: true }).selectOption('piano')
  await generate(page)
  await question(page)
  await expect(page.locator('.key.lit').first()).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar reprodução' }).click()
  await expect(phase(page, 'cancelled')).toBeVisible()
  await expect(page.locator('.key.lit')).toHaveCount(0)
  const key = page.getByRole('button', { name: 'Tecla C5', exact: true })
  await expect(key).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('button', { name: 'Somente nota misteriosa' }).click()
  await expect(phase(page, 'awaitingAnswer')).toBeVisible()
  const before = await page.evaluate(() => window.observedVoices.length)
  await key.focus()
  await key.press('Enter')
  await expect(page.getByText('Resposta correta', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tecla C4, resposta correta' })).toBeVisible()
  expect(await page.evaluate(() => window.observedVoices.length)).toBe(before)
  await page.getByRole('button', { name: 'Sequência completa' }).click()
  await expect(page.locator('.key.lit').first()).toBeVisible()
  await page.getByRole('link', { name: 'Laboratório' }).click()
  await expect(page.locator('.key.lit')).toHaveCount(0)
  await page.getByRole('link', { name: 'Histórico' }).click()
  await expect(page.getByText('Tentativas', { exact: true }).locator('..').getByText('1', { exact: true })).toBeVisible()
})

test('memória melódica confirma notas repetidas, permite editar e aumenta a dificuldade após acerto', async ({ page }) => {
  await training(page, 'memory')
  await generate(page)
  await question(page)
  await expect(phase(page, 'awaitingAnswer')).toBeVisible()
  const key = page.getByRole('button', { name: 'Tecla C4', exact: true })
  const confirm = page.getByRole('button', { name: 'Confirmar resposta' })
  await key.click()
  await expect(confirm).toBeDisabled()
  await page.getByRole('button', { name: 'Desfazer última nota' }).click()
  await expect(page.getByText('0 de 2 notas inseridas')).toBeVisible()
  await key.click()
  await key.click()
  await page.getByRole('button', { name: 'Limpar sequência' }).click()
  await expect(confirm).toBeDisabled()
  await key.click()
  await key.click()
  await confirm.click()
  await expect(page.getByRole('list', { name: 'Correção por posição' }).getByText('✓ Certa')).toHaveCount(2)
  await page.getByRole('button', { name: 'Ouvir sua resposta' }).click()
  await expect.poll(() => page.evaluate(() => window.observedVoices.length)).toBe(4)
  await page.getByRole('button', { name: 'Próxima questão' }).click()
  await expect(page.getByText('0 de 3 notas inseridas')).toBeVisible()
})

test('nota intrusa recusa cromática e explica a altura externa ao confirmar', async ({ page }) => {
  await training(page, 'intruder')
  await page.getByText('Configurações de nota intrusa', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Escala', exact: true }).selectOption('Cromática')
  await generate(page)
  await expect(page.getByRole('alert')).toContainText('não tem notas externas')
  await page.getByRole('combobox', { name: 'Escala', exact: true }).selectOption('Maior')
  await generate(page)
  await question(page)
  await page.getByRole('group', { name: 'Respostas' }).getByRole('button', { name: '1', exact: true }).click()
  await expect(page.getByText('C#4, na posição 1, está fora de C (Maior).')).toBeVisible()
  await expect(page.getByText('Resposta correta', { exact: true })).toBeVisible()
})

test('toca tríades arpejadas e revela as notas constituintes somente na correção', async ({ page }) => {
  await training(page, 'chord')
  await page.getByText('Configurações de reconhecimento de acordes', { exact: true }).click()
  await page.getByLabel('Nota fundamental').fill('Db4')
  await page.getByLabel('Reprodução do acorde').selectOption('arpeggio')
  await generate(page)
  await question(page)
  await expect(phase(page, 'playingMystery')).toBeVisible()
  await expect(page.locator('.key.lit')).toHaveCount(0)
  await page.getByRole('group', { name: 'Respostas' }).getByRole('button', { name: 'Maior', exact: true }).click()
  await expect(page.getByText('Tríade maior em posição fundamental: Db4 – F4 – Ab4.')).toBeVisible()
  const times = await page.evaluate(() => window.observedVoices.map(voice => voice.time))
  expect(times).toHaveLength(3)
  expect(times[2] - times[0]).toBeCloseTo(0.84)
})

test('encontre a tônica funciona offline no viewport estreito e revela a tonalidade após resposta', async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await training(page, 'tonic')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.getByLabel('Modalidade').selectOption('tonic')
  await page.evaluate(() => { Math.random = () => 0 })
  await generate(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await question(page)
  await expect(phase(page, 'playingMystery')).toBeVisible()
  await expect(page.getByText('C maior · tônica C4', { exact: false })).toHaveCount(0)
  await expect(page.locator('.key.lit')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tecla C4', exact: true }).click()
  await expect(page.getByText('C maior · tônica C4', { exact: false })).toBeVisible()
})
