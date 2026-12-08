import { Select } from './controls'
import { TonalityFields } from './scale-lab'
import { type Direction, type IntervalName, intervalOptions } from '../engines/exercises'
import { defaultTiming, type ContextFrequency, type ScaleDirection, type TonalTiming } from '../engines/tonal-context'
import { chordQualities, type ChordQuality, type ContextOptions, type Modality, type TonicMode, type TonicModel } from '../engines/training'
import { buildScale } from '../engines/music'

export const initialSettings = {
  tonic: 'C', scale: 'Maior' as ContextOptions['scale'], octave: 4,
  excludedDegrees: [] as string[], octaveMode: 'fixed' as ContextOptions['octaveMode'],
  answer: 'name' as ContextOptions['answer'], frequency: 'always' as ContextFrequency,
  scaleDirection: 'ascending' as ScaleDirection, knownNote: 'G4',
  speed: 'normal', timing: defaultTiming,
  direction: 'ascending' as Direction, start: '', excludedIntervals: [] as IntervalName[],
  length: 2, arpeggiated: false, root: '', excludedQualities: [] as ChordQuality[],
  tonicMode: 'mixed' as TonicMode, tonicModel: 'cadence' as TonicModel,
}

export type Settings = typeof initialSettings
type Change = (settings: Partial<Settings>) => void

export function selectedTiming(settings: Settings): TonalTiming {
  if (settings.speed === 'custom') return settings.timing
  const ratio = settings.speed === 'slow' ? 1.35 : settings.speed === 'fast' ? 0.72 : 1
  const scaleMs = (value: number) => Math.round(value * ratio)
  return {
    step: scaleMs(defaultTiming.step), scaleDuration: scaleMs(defaultTiming.scaleDuration), afterScale: scaleMs(defaultTiming.afterScale),
    tonicDuration: scaleMs(defaultTiming.tonicDuration), tonicGap: scaleMs(defaultTiming.tonicGap),
    beforeMystery: scaleMs(defaultTiming.beforeMystery), mysteryDuration: scaleMs(defaultTiming.mysteryDuration), repeats: settings.timing.repeats,
  }
}

function Options<T extends string>({ legend, items, excluded, change }: {
  legend: string; items: { id: T; label: string }[]; excluded: readonly T[]; change(values: T[]): void
}) {
  return <fieldset className="option-set"><legend>{legend}</legend>{items.map(({ id, label }) => <label key={id}>
    <input type="checkbox" checked={!excluded.includes(id)} onChange={event =>
      change(event.target.checked ? excluded.filter(value => value !== id) : [...excluded, id])}/>{label}
  </label>)}</fieldset>
}

const timingFields = {
  step: 'Passo da escala', scaleDuration: 'Duração da nota da escala', afterScale: 'Pausa após a escala',
  tonicDuration: 'Duração da tônica', tonicGap: 'Silêncio entre tônicas',
  beforeMystery: 'Pausa antes da nota misteriosa', mysteryDuration: 'Duração da nota misteriosa',
} as const
const timingKeys = Object.keys(timingFields) as (keyof typeof timingFields)[]

function TonalSettings({ settings, change }: { settings: Settings; change: Change }) {
  const { tonic, scale, octave, frequency, timing } = settings
  return <>
    <div className="fields three">
      <Select label="Resposta" value={settings.answer} change={value => change({ answer: value as Settings['answer'] })}>
        <option value="name">Nome da nota</option><option value="degree">Grau</option><option value="piano">Piano virtual</option>
      </Select>
      <Select label="Oitava do alvo" value={settings.octaveMode} change={value => change({ octaveMode: value as Settings['octaveMode'] })}>
        <option value="fixed">Fixa</option><option value="variable">Variável</option>
      </Select>
      <Select label="Contextualização" value={frequency} change={value => change({ frequency: value as ContextFrequency })}>
        <option value="always">Escala em todas as questões</option><option value="first">Escala no início da sessão</option>
        <option value="manual">Escala sob demanda</option><option value="tonic">Apenas a tônica</option><option value="known">Nota conhecida</option>
      </Select>
    </div>
    {frequency === 'known' && <label className="field">Nota de referência<input value={settings.knownNote} onChange={event => change({ knownNote: event.target.value })}/></label>}
    <Options legend="Graus possíveis" items={buildScale(tonic + octave, scale).map(note => ({ id: note.degree, label: `${note.degree} · ${note.pitchClass}` }))}
      excluded={settings.excludedDegrees} change={excludedDegrees => change({ excludedDegrees })}/>
    <details className="training-settings"><summary>Temporização e direção da escala</summary>
      <div className="fields three">
        <Select label="Direção da escala" value={settings.scaleDirection} change={value => change({ scaleDirection: value as ScaleDirection })}>
          <option value="ascending">Ascendente</option><option value="descending">Descendente</option><option value="both">Ascendente e descendente</option>
        </Select>
        <Select label="Velocidade" value={settings.speed} change={speed => change({ speed })}>
          <option value="slow">Lenta</option><option value="normal">Normal</option><option value="fast">Rápida</option><option value="custom">Personalizada</option>
        </Select>
        <Select label="Repetições da tônica" value={timing.repeats} change={value => change({ timing: { ...timing, repeats: +value } })}>
          {[1, 2, 3, 4, 5, 6].map(value => <option key={value}>{value}</option>)}
        </Select>
      </div>
      {settings.speed === 'custom' && <div className="fields three">
        {timingKeys.map(key => <label className="field" key={key}>{timingFields[key]} (ms)
          <input type="number" min={0} max={5000} step={1} value={timing[key]}
            onChange={event => change({ timing: { ...timing, [key]: Math.max(0, Math.min(5000, +event.target.value)) } })}/>
        </label>)}
      </div>}
    </details>
  </>
}

export function TrainingSettings({ kind, settings, change }: { kind: Modality; settings: Settings; change: Change }) {
  const { tonic, scale, octave } = settings
  return <>
    {(kind === 'note' || kind === 'memory' || kind === 'intruder') && <TonalityFields {...{ tonic, scale, octave }}
      setTonic={value => change({ tonic: value, excludedDegrees: [] })}
      setScale={value => change({ scale: value, excludedDegrees: [] })}
      setOctave={value => change({ octave: value, excludedDegrees: [] })}/>}
    {kind === 'note' && <TonalSettings {...{ settings, change }}/>}
    {kind === 'interval' && <>
      <div className="fields two">
        <label className="field">Nota inicial<input value={settings.start} placeholder="Aleatória (ou C4)" onChange={event => change({ start: event.target.value })}/></label>
        <Select label="Direção" value={settings.direction} change={value => change({ direction: value as Direction })}>
          <option value="ascending">Ascendente</option><option value="descending">Descendente</option><option value="harmonic">Harmônico</option>
        </Select>
      </div>
      <Options legend="Intervalos possíveis" items={(Object.keys(intervalOptions) as IntervalName[]).map(id => ({ id, label: intervalOptions[id] }))}
        excluded={settings.excludedIntervals} change={excludedIntervals => change({ excludedIntervals })}/>
    </>}
    {kind === 'memory' && <div className="fields two">
      <Select label="Comprimento da sequência" value={settings.length} change={value => change({ length: +value })}>
        {[2, 3, 4, 5, 6, 7, 8].map(value => <option key={value} value={value}>{value} notas</option>)}
      </Select>
    </div>}
    {kind === 'chord' && <>
      <div className="fields two">
        <label className="field">Nota fundamental<input value={settings.root} placeholder="Aleatória (ou C4)" onChange={event => change({ root: event.target.value })}/></label>
        <Select label="Reprodução do acorde" value={settings.arpeggiated ? 'arpeggio' : 'chord'} change={value => change({ arpeggiated: value === 'arpeggio' })}>
          <option value="chord">Simultânea</option><option value="arpeggio">Arpejada</option>
        </Select>
      </div>
      <Options legend="Qualidades possíveis" items={(Object.keys(chordQualities) as ChordQuality[]).map(id => ({ id, label: chordQualities[id].label }))}
        excluded={settings.excludedQualities} change={excludedQualities => change({ excludedQualities })}/>
    </>}
    {kind === 'tonic' && <div className="fields two">
      <Select label="Modo tonal" value={settings.tonicMode} change={value => change({ tonicMode: value as TonicMode })}>
        <option value="mixed">Maior e menor</option><option value="major">Maior</option><option value="minor">Menor</option>
      </Select>
      <Select label="Modelo de contexto" value={settings.tonicModel} change={value => change({ tonicModel: value as TonicModel })}>
        <option value="cadence">Cadência</option><option value="melody">Melodia e cadência</option><option value="scale">Escala e cadência</option>
      </Select>
    </div>}
  </>
}
