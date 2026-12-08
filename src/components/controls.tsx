import { ChevronDown, AudioLines, CircleAlert, CircleCheck, LoaderCircle, Volume2, Square } from 'lucide-react'
import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { pianoEngine } from '../engines/piano'
import { planFrame, sequence, type AudioEvent } from '../engines/audio-plan'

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
  const request = useRef(0)
  const stop = useCallback(() => {
    request.current++
    pianoEngine.stop()
    setActive([])
  }, [])

  async function play<T extends AudioEvent>(events: readonly T[], options?: {
    visible?(event: T): boolean
    onFrame?(elapsed: number): void
  }): Promise<'finished' | 'cancelled' | 'error'> {
    stop()
    const id = request.current
    setError('')
    try {
      const playback = await pianoEngine.play(events)
      if (!playback || id !== request.current) return 'cancelled'
      return await new Promise(resolve => {
        let previous = ''
        const frame = () => {
          if (id !== request.current || !playback.isCurrent()) { resolve('cancelled'); return }
          const elapsed = playback.elapsed()
          const { active, done } = planFrame(events, elapsed)
          const notes = [...new Set(active.filter(event => options?.visible?.(event) ?? true).flatMap(event => event.notes))]
          const fingerprint = notes.join(',')
          if (fingerprint !== previous) {
            previous = fingerprint
            setActive(notes)
          }
          options?.onFrame?.(elapsed)
          if (done) resolve('finished')
          else requestAnimationFrame(frame)
        }
        frame()
      })
    } catch {
      if (id !== request.current) return 'cancelled'
      setActive([])
      setError('Falha ao carregar ou reproduzir o piano. Tente novamente.')
      return 'error'
    }
  }
  return {
    status, volume, error, active, play, stop,
    note: (midi: number) => play(sequence([midi])),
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
