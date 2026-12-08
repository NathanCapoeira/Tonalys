import { useEffect, useRef, useState } from 'react'
import { AudioLines, CircleCheck, CircleX, Headphones, Play, Square } from 'lucide-react'
import { sequence, type PerformanceEvent } from '../engines/audio-plan'
import { midiToNote } from '../engines/music'
import { evaluateRound, modalities, performance, type TrainingRound } from '../engines/training'
import { isPlaying, transition, type TrainingAction, type TrainingState } from '../engines/training-state'
import { useLearning } from '../store'
import { type PianoControls } from './controls'
import { PianoKeyboard } from './keyboard'

const statuses: Record<TrainingState, string> = {
  idle: 'Pronto para ouvir', loading: 'Preparando áudio', playingScale: 'Ouvindo a escala',
  playingTonic: 'Ouvindo a tônica', playingMystery: 'Ouvindo a pergunta',
  awaitingAnswer: 'Aguardando sua resposta', correct: 'Questão respondida', incorrect: 'Questão respondida',
  playingComparison: 'Ouvindo a comparação', completed: 'Questão concluída', cancelled: 'Reprodução cancelada',
  error: 'Falha na reprodução. Tente novamente.',
}
type Result = ReturnType<typeof evaluateRound> & { given?: number; melody: number[] }

export function Round({ round, id, audio, number, next, onContext }: {
  round: TrainingRound; id: string; audio: PianoControls; number: number
  next(advance: boolean): void; onContext(key: string): void
}) {
  const record = useLearning(state => state.record)
  const statusRef = useRef<TrainingState>('idle')
  const [status, setStatus] = useState<TrainingState>('idle')
  const [heard, setHeard] = useState(false)
  const plays = useRef(0)
  const started = useRef(Date.now())
  const request = useRef(0)
  const [result, setResult] = useState<Result>()
  const [melody, setMelody] = useState<number[]>([])
  const [saveError, setSaveError] = useState(false)
  const { stop } = audio
  useEffect(() => () => { request.current++; stop() }, [stop])

  function send(action: TrainingAction) {
    statusRef.current = transition(statusRef.current, action)
    setStatus(statusRef.current)
  }

  function cancel() {
    request.current++
    stop()
    send({ type: 'cancel' })
  }

  useEffect(() => {
    const onHidden = () => {
      if (!document.hidden || !isPlaying(statusRef.current)) return
      request.current++
      stop()
      statusRef.current = transition(statusRef.current, { type: 'cancel' })
      setStatus(statusRef.current)
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [stop])

  async function play(events: readonly PerformanceEvent[], countsAsQuestion = false) {
    if (isPlaying(statusRef.current) || !events.length) return
    const returnState = result ? (result.correct ? 'correct' : 'incorrect') : heard ? 'awaitingAnswer' : 'idle'
    send({ type: 'start' })
    if (!isPlaying(statusRef.current)) return
    const token = ++request.current
    const outcome = await audio.play(events, {
      visible: event => event.phase !== 'playingMystery',
      onFrame(elapsed) {
        const phase = events.findLast(event => event.offset <= elapsed)?.phase
        if (phase && token === request.current && phase !== statusRef.current) send({ type: 'frame', phase })
      },
    })
    if (token !== request.current) return
    if (outcome !== 'finished') {
      send({ type: outcome === 'error' ? 'failure' : 'cancel' })
      return
    }
    if (round.contextKey && events.some(event => event.phase === 'playingScale')) onContext(round.contextKey)
    if (countsAsQuestion && !result) {
      plays.current++
      setHeard(true)
      send({ type: 'finish', to: 'awaitingAnswer' })
    } else {
      send({ type: 'finish', to: returnState })
    }
  }

  function submit(answer: string | number | readonly number[]) {
    if (statusRef.current !== 'awaitingAnswer' || !heard || result) return
    const outcome = evaluateRound(round, answer)
    if (!outcome.answer) return
    send({ type: 'answer', correct: outcome.correct })
    const given = typeof answer === 'number' ? answer : undefined
    const selectedMelody = typeof answer === 'object' ? [...answer] : []
    setResult({ ...outcome, given, melody: selectedMelody })
    const time = Date.now()
    void record({ ...outcome, id, time, skill: round.skill, modality: round.kind,
      settings: { ...round.settings, volume: audio.volume }, replays: Math.max(0, plays.current - 1), durationMs: time - started.current,
      expectedNotes: round.expectedNotes,
      playedNotes: given === undefined ? (selectedMelody.length ? selectedMelody
        : round.comparison[outcome.answer]?.flatMap(event => event.notes)) : [given],
    }).then(saved => setSaveError(!saved))
  }

  const busy = isPlaying(status)
  const awaiting = status === 'awaitingAnswer' && !result
  const melodyMode = round.mode === 'melody'
  const targetLength = round.expectedNotes.length
  const questionEvents = round.question.filter(event => event.phase === 'playingMystery')
  const source = questionEvents.map(event => ({ ...event, offset: event.offset - questionEvents[0].offset }))
  const answerPlan = result?.given !== undefined ? sequence([result.given], { duration: 0.65 })
    : result?.melody.length ? sequence(result.melody, { step: 0.47 }) : result && round.comparison[result.answer]
  const chosen = result && round.choices.find(choice => choice.id === result.answer)
  const chosenNote = result?.given ?? (round.kind === 'note' && answerPlan ? answerPlan[0]?.notes[0] : undefined)
  const noteDifference = round.kind === 'note' && chosenNote !== undefined
    ? Math.abs(chosenNote - round.expectedNotes[0]) : undefined

  const onKey = result && !busy ? (note: number) => void play(performance(sequence([note]), 'playingComparison'))
    : awaiting && round.mode === 'piano' ? (note: number) => submit(note)
    : awaiting && melodyMode ? (note: number) => setMelody(current => current.length < targetLength ? [...current, note] : current)
    : undefined
  const keyboardHint = result ? 'Exploração livre. Toque para ouvir.'
    : round.mode === 'piano' ? 'Modo resposta. A tecla escolhida registra a resposta sem tocar.'
    : melodyMode ? 'Modo resposta. Insira a sequência com as teclas.' : 'As notas do desafio são reveladas após a resposta.'

  return <>
    <section className="panel training-round" aria-labelledby="round-heading">
      <div className="panel-heading"><span className="icon-tile"><Headphones size={20}/></span><div>
        <h2 id="round-heading">{modalities[round.kind].name}</h2><p>Questão {number} · {modalities[round.kind].goal}</p>
      </div></div>
      <div className="exercise-status" role="status" data-phase={status}><AudioLines size={16}/> {status === 'playingTonic' && round.settings.frequency === 'known' ? 'Ouvindo a referência' : statuses[status]}</div>
      <div className="button-row">
        <button className="button primary" disabled={busy} onClick={() => void play(result ? performance(source, 'playingComparison') : round.question, true)}>
          <Play size={16}/> {result ? 'Ouvir pergunta novamente' : heard ? 'Repetir pergunta' : 'Ouvir pergunta'}
        </button>
        {round.full && <button className="button subtle" disabled={busy} onClick={() => void play(round.full!, true)}>Sequência completa</button>}
        {round.scale && <button className="button subtle" disabled={busy} onClick={() => void play(round.scale!)}>Somente escala</button>}
        {round.tonic && <button className="button subtle" disabled={busy} onClick={() => void play(round.tonic!)}>
          {round.settings.frequency === 'known' ? 'Somente referência' : 'Somente tônica'}
        </button>}
        {round.kind === 'note' && <button className="button subtle" disabled={busy} onClick={() => void play(result ? performance(source, 'playingComparison') : source, true)}>Somente nota misteriosa</button>}
        <button className="button subtle" disabled={!busy} onClick={cancel}><Square size={14}/> Cancelar reprodução</button>
        <button className="button subtle" onClick={() => {
          if (result && !busy) send({ type: 'complete' })
          else cancel()
          next(Boolean(result?.correct))
        }}>Próxima questão</button>
      </div>
    </section>

    <PianoKeyboard {...round.keyboard} active={audio.active} onNote={onKey} description={keyboardHint}
      result={result ? { expected: round.expectedNotes, given: result.correct ? undefined : chosenNote } : undefined}/>

    <section className="panel round compact" aria-label="Resposta e correção">
      {round.mode === 'choice' && <div className="option-set" role="group" aria-label="Respostas">
        {round.choices.map(choice => <button key={choice.id} disabled={!awaiting}
          className={`button subtle ${result?.expected === choice.id ? 'correct' : result?.answer === choice.id ? 'incorrect' : ''}`}
          onClick={() => submit(choice.id)}>
          {choice.label}{result?.expected === choice.id ? ' ✓' : result?.answer === choice.id ? ' ×' : ''}
        </button>)}
      </div>}
      {round.mode === 'piano' && !result && <p>Use uma tecla do piano para responder.</p>}
      {melodyMode && <>
        <p>{melody.length} de {targetLength} notas inseridas</p>
        <ol className="melody-slots" aria-label={result ? 'Correção por posição' : 'Sequência inserida'}>
          {Array.from({ length: targetLength }, (_, index) => {
            const entered = melody[index]
            const expected = result ? round.expectedNotes[index] : undefined
            const match = entered === expected
            return <li key={index} className={expected === undefined ? '' : match ? 'success' : 'error'}>
              <small>{index + 1}</small>
              {entered === undefined ? '—' : midiToNote(entered).name}
              {expected !== undefined && <small>{match ? '✓ Certa' : `× Esperada: ${midiToNote(expected).name}`}</small>}
            </li>
          })}
        </ol>
        {!result && <div className="button-row">
          <button className="button subtle" disabled={!awaiting || !melody.length} onClick={() => setMelody(notes => notes.slice(0, -1))}>Desfazer última nota</button>
          <button className="button subtle" disabled={!awaiting || !melody.length} onClick={() => setMelody([])}>Limpar sequência</button>
          <button className="button primary" disabled={!awaiting || melody.length !== targetLength} onClick={() => submit(melody)}>Confirmar resposta</button>
        </div>}
      </>}
      {result && <div className="feedback" role="status">
        <strong className={result.correct ? 'success' : 'error'}>
          {result.correct ? <CircleCheck size={17}/> : <CircleX size={17}/>} {result.correct ? 'Resposta correta' : 'Resposta incorreta'}
        </strong>
        <p>{round.feedback}</p>
        {!result.correct && !melodyMode && <p>
          Sua resposta: {chosenNote === undefined ? chosen?.label : midiToNote(chosenNote).name}
          {noteDifference !== undefined && ` · distância de ${noteDifference} semitom(ns) até a altura ouvida`}.
        </p>}
        <div className="button-row">
          <button className="button subtle" disabled={busy} onClick={() => void play(performance(round.kind === 'tonic'
            ? sequence(round.expectedNotes) : source, 'playingComparison'))}><Play size={16}/> Ouvir resposta correta</button>
          {(!result.correct || melodyMode) && answerPlan && <button className="button subtle" disabled={busy}
            onClick={() => void play(performance(answerPlan, 'playingComparison'))}><Play size={16}/> Ouvir sua resposta</button>}
        </div>
      </div>}
      {saveError && <p className="error" role="alert">Não foi possível salvar a tentativa neste dispositivo.</p>}
    </section>
  </>
}
