import { useRef, useState } from 'react'
import { AudioLines, CircleCheck, CircleX, Headphones, ListChecks, Play, RotateCw } from 'lucide-react'
import { evaluate, intervalExercise, intervalOptions, mysteryNote, type Direction, type Exercise, type IntervalName, type MysteryOptions } from '../engines/exercises'
import { buildScale, type ScaleName } from '../engines/music'
import { summarize } from '../engines/learning'
import { useLearning } from '../store'
import { Select, type PianoControls } from './controls'
import { TonalityFields } from './scale-lab'

type Kind = Exercise['kind']
const labels: Record<Kind, string> = { note: 'Nota misteriosa', interval: 'Reconhecimento de intervalos' }

function Options<T extends string | number>({ legend, items, excluded, change }: {
  legend: string; items: { id: T; label: string }[]; excluded: T[]; change(values: T[]): void
}) {
  return <fieldset className="option-set"><legend>{legend}</legend>{items.map(({ id, label }) => <label key={id}>
    <input type="checkbox" checked={!excluded.includes(id)} onChange={event =>
      change(event.target.checked ? excluded.filter(value => value !== id) : [...excluded, id])}/>{label}
  </label>)}</fieldset>
}

export function Training({ audio }: { audio: PianoControls }) {
  const [kind, setKind] = useState<Kind>('note')
  const [exercise, setExercise] = useState<{ id: string; data: Exercise }>()
  const [tonic, setTonic] = useState<string>('C')
  const [scale, setScale] = useState<ScaleName>('Maior')
  const [octave, setOctave] = useState(4)
  const [reference, setReference] = useState<MysteryOptions['reference']>('tonic')
  const [knownNote, setKnownNote] = useState('G4')
  const [answer, setAnswer] = useState<MysteryOptions['answer']>('name')
  const [direction, setDirection] = useState<Direction>('ascending')
  const [start, setStart] = useState('')
  const [excludedNotes, setExcludedNotes] = useState<number[]>([])
  const [excludedIntervals, setExcludedIntervals] = useState<IntervalName[]>([])
  const [error, setError] = useState('')
  const record = useLearning(state => state.record)
  const notes = buildScale(tonic + octave, scale)

  function generate() {
    try {
      const next = kind === 'note'
        ? mysteryNote({ tonic, scale, octave, reference, knownNote, answer,
          candidates: notes.filter(note => !excludedNotes.includes(note.midi)).map(note => note.midi) })
        : intervalExercise({ start: start.trim() || undefined, direction,
          intervals: (Object.keys(intervalOptions) as IntervalName[]).filter(id => !excludedIntervals.includes(id)) })
      audio.stop()
      setError('')
      setExercise({ id: crypto.randomUUID(), data: next })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Falha na geração do exercício.')
    }
  }

  return <div className="training-grid">
    <section className="panel">
      <div className="panel-heading"><span className="icon-tile"><ListChecks size={20}/></span><div>
        <h2>Configurar exercício</h2><p>Escolha o conteúdo da próxima rodada.</p>
      </div></div>
      <div className="fields"><Select label="Modalidade" value={kind} change={value => { audio.stop(); setKind(value as Kind); setExercise(undefined); setError('') }}>
        {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Select></div>
      {kind === 'note' ? <>
        <TonalityFields {...{ tonic, scale, octave }}
          setTonic={value => { setTonic(value); setExcludedNotes([]) }}
          setScale={value => { setScale(value); setExcludedNotes([]) }}
          setOctave={value => { setOctave(value); setExcludedNotes([]) }}/>
        <div className="fields two">
          <Select label="Referência" value={reference} change={value => setReference(value as MysteryOptions['reference'])}>
            <option value="tonic">Tônica</option><option value="known">Nota conhecida</option><option value="scale">Escala</option>
          </Select>
          <Select label="Resposta" value={answer} change={value => setAnswer(value as MysteryOptions['answer'])}>
            <option value="name">Nome da nota</option><option value="degree">Grau</option>
          </Select>
        </div>
        {reference === 'known' && <label className="field">Nota de referência<input value={knownNote} onChange={event => setKnownNote(event.target.value)}/></label>}
        <Options legend="Notas possíveis" items={notes.map(note => ({ id: note.midi, label: note.pitchClass }))}
          excluded={excludedNotes} change={setExcludedNotes}/>
      </> : <>
        <div className="fields two">
          <label className="field">Nota inicial<input value={start} placeholder="Aleatória (ou C4)" onChange={event => setStart(event.target.value)}/></label>
          <Select label="Direção" value={direction} change={value => setDirection(value as Direction)}>
            <option value="ascending">Ascendente</option><option value="descending">Descendente</option><option value="harmonic">Harmônico</option>
          </Select>
        </div>
        <Options legend="Intervalos possíveis" items={(Object.keys(intervalOptions) as IntervalName[]).map(id => ({ id, label: intervalOptions[id] }))}
          excluded={excludedIntervals} change={setExcludedIntervals}/>
      </>}
      <button className="button primary" onClick={generate}><RotateCw size={16}/> Novo exercício</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    {exercise ? <Round key={exercise.id} exercise={exercise.data} audio={audio} record={record}/> :
      <section className="panel empty"><Headphones size={28}/><h2>{labels[kind]}</h2><p>Gere um exercício para começar a ouvir.</p></section>}
  </div>
}

function Round({ exercise, audio, record }: { exercise: Exercise; audio: PianoControls; record: ReturnType<typeof useLearning.getState>['record'] }) {
  const [plays, setPlays] = useState(0)
  const [result, setResult] = useState<ReturnType<typeof evaluate>>()
  const submitted = useRef(false)
  function submit(id: string) {
    if (!plays || submitted.current) return
    submitted.current = true
    const outcome = evaluate(exercise, id)
    setResult(outcome)
    void record({ ...outcome, id: crypto.randomUUID(), time: Date.now(),
      skill: exercise.skill, replays: Math.max(0, plays - 1) })
  }
  return <section className="panel round">
    <div className="panel-heading"><span className="icon-tile"><Headphones size={20}/></span><div>
      <h2>{labels[exercise.kind]}</h2><p>Ouça o piano e escolha a resposta.</p>
    </div></div>
    <div className="button-row">
      {exercise.reference.length > 0 && <button className="button subtle" onClick={() => void audio.play(exercise.reference)}><AudioLines size={16}/> Ouvir referência</button>}
      <button className="button primary" onClick={async () => { if (await audio.play(exercise.question)) setPlays(value => value + 1) }}>
        <Play size={16}/> {plays ? 'Repetir pergunta' : 'Ouvir pergunta'}
      </button>
    </div>
    <div className="option-set" role="group" aria-label="Respostas">
      {exercise.choices.map(choice => <button key={choice.id} disabled={!plays || Boolean(result)}
        className={`button subtle ${result?.expected === choice.id ? 'correct' : result?.answer === choice.id ? 'incorrect' : ''}`}
        onClick={() => submit(choice.id)}>{choice.label}</button>)}
    </div>
    {result && <div className="feedback" role="status">
      <strong className={result.correct ? 'success' : 'error'}>{result.correct ? <CircleCheck size={17}/> : <CircleX size={17}/>} {result.correct ? 'Resposta correta' : 'Resposta incorreta'}</strong>
      <p>{exercise.feedback}</p>
      <div className="button-row">
        <button className="button subtle" onClick={() => void audio.play(exercise.question)}><Play size={16}/> Ouvir resposta correta</button>
        {!result.correct && <button className="button subtle" onClick={() => void audio.play(exercise.comparison[result.answer])}><Play size={16}/> Ouvir sua resposta</button>}
      </div>
    </div>}
  </section>
}

export function History() {
  const { attempts, sessions, error } = useLearning()
  const stats = summarize(attempts)
  return <section className="panel history">
    <h2>Histórico local</h2>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="metrics">{Object.entries({ Tentativas: stats.total, Acertos: stats.correct, Erros: stats.incorrect, Repetições: stats.replays, Sessões: sessions.length })
      .map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    {attempts.length === 0 ? <p>Conclua um exercício para registrar a primeira tentativa.</p> : <>
      <h3>Precisão por habilidade</h3>
      <ul>{[...stats.skills].map(([skill, score]) => <li key={skill}>{skill} <strong>{Math.round(score.accuracy * 100)}% ({score.correct}/{score.total})</strong></li>)}</ul>
      <h3>Confusões recorrentes</h3>
      {stats.confusions.length === 0 ? <p>Nenhuma confusão recorrente registrada.</p> : <ul>{stats.confusions.map(item =>
        <li key={JSON.stringify(item)}>{item.skill} · {item.expected} → {item.answer} <strong>{item.count}×</strong></li>)}</ul>}
      <h3>Sessões</h3>
      <ul>{sessions.map(session => <li key={session.id}>{new Date(session.startedAt).toLocaleString('pt-BR')}
        <strong>{attempts.filter(attempt => attempt.sessionId === session.id).length} tentativa(s)</strong></li>)}</ul>
    </>}
  </section>
}
