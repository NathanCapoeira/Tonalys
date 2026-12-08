import { ChevronDown, AudioLines, CircleAlert, CircleCheck, LoaderCircle, Volume2, Square } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { pianoEngine } from '../engines/piano'
import { sequence, type AudioEvent } from '../engines/audio-plan'

export function Select({ label, value, change, children }: {
  label: string; value: string | number; change(value: string): void; children: ReactNode
}) {
  return <label className="field"><span>{label}</span><span className="select-wrap">
    <select value={value} onChange={event => change(event.target.value)}>{children}</select>
    <ChevronDown size={15} aria-hidden="true" />
  </span></label>
}

export function usePiano() {
  const status = useSyncExternalStore(pianoEngine.subscribe, pianoEngine.getStatus)
  const [volume, setVolume] = useState(65)
  const [error, setError] = useState('')
  const [active, setActive] = useState<number[]>([])
  async function play(events: readonly AudioEvent[]) {
    setError('')
    try {
      const played = await pianoEngine.play(events)
      if (played) setActive([...events[0].notes])
      return played
    } catch {
      setActive([])
      setError('Falha ao carregar ou reproduzir o piano. Tente novamente.')
      return false
    }
  }
  return {
    status, volume, error, active, play,
    note: (midi: number) => play(sequence([midi])),
    stop: () => { pianoEngine.stop(); setActive([]) },
    changeVolume: (level: number) => { pianoEngine.setVolume(level / 100); setVolume(level) },
    async prepare() {
      setError('')
      try { await pianoEngine.prepare() }
      catch { setError('Falha ao carregar o piano. Tente novamente.') }
    },
  }
}
export type PianoControls = ReturnType<typeof usePiano>

export function AudioPanel({ audio }: { audio: PianoControls }) {
  const { status, volume } = audio
  const Icon = { idle: CircleAlert, loading: LoaderCircle, ready: CircleCheck, error: CircleAlert }[status]
  const labels = { idle: 'Aguardando ativação', loading: 'Carregando amostras', ready: 'Piano pronto', error: 'Falha no carregamento' }
  return <section className="panel audio-panel" aria-labelledby="audio-heading">
    <div className="panel-heading"><span className="icon-tile"><AudioLines size={20}/></span><div>
      <h2 id="audio-heading">Motor de áudio</h2><p>Salamander Grand Piano</p>
    </div></div>
    <div className={`audio-state ${status}`} role="status"><Icon size={16}/> {labels[status]}</div>
    {status !== 'ready' && <button className="button primary fill" disabled={status === 'loading'} onClick={() => void audio.prepare()}>
      <Volume2 size={17}/> {status === 'error' ? 'Tentar novamente' : 'Ativar áudio'}
    </button>}
    <label className="volume"><span><Volume2 size={16}/> Volume <output>{volume}%</output></span>
      <input type="range" min="0" max="100" value={volume} onChange={event => audio.changeVolume(+event.target.value)}/>
    </label>
    <button className="button subtle fill" onClick={audio.stop}><Square size={14}/> Parar reprodução</button>
    {audio.error && <p className="error" role="alert">{audio.error}</p>}
  </section>
}
