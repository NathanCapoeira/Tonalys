import { useState } from 'react'
import { Headphones, ListChecks, RotateCw } from 'lucide-react'
import { buildScale } from '../engines/music'
import { intervalOptions, type IntervalName } from '../engines/exercises'
import { chordQualities, chordRound, findTonic, intervalRound, intruderNote, melodicMemory, modalities, tonalMystery, type ChordQuality, type Modality, type TrainingRound } from '../engines/training'
import { Select, type PianoControls } from './controls'
import { initialSettings, selectedTiming, TrainingSettings, type Settings } from './training-settings'
import { Round } from './training-round'

const kinds = Object.keys(modalities) as Modality[]
const skills = [...new Set(kinds.map(kind => modalities[kind].skill))]
const heardContexts = new Set<string>()

export function Training({ audio }: { audio: PianoControls }) {
  const [kind, setKind] = useState<Modality>('note')
  const [settings, setSettings] = useState(initialSettings)
  const [exercise, setExercise] = useState<{ id: string; data: TrainingRound; number: number }>()
  const [number, setNumber] = useState(0)
  const [error, setError] = useState('')
  const { tonic, scale, octave } = settings
  const selected = modalities[kind]

  function clear() {
    audio.stop()
    setExercise(undefined)
    setError('')
  }

  function change(update: Partial<Settings>) {
    clear()
    setSettings(previous => ({ ...previous, ...update }))
  }

  function generate(advance = false) {
    clear()
    let data: TrainingRound
    const tonality = { tonic, scale, octave }
    try {
      switch (kind) {
        case 'note': {
          const degrees = buildScale(tonic + octave, scale).map(note => note.degree).filter(degree => !settings.excludedDegrees.includes(degree))
          data = tonalMystery({ ...tonality, degrees, octaveMode: settings.octaveMode, answer: settings.answer,
            frequency: settings.frequency, direction: settings.scaleDirection, timing: selectedTiming(settings),
            knownNote: settings.frequency === 'known' ? settings.knownNote.trim() : undefined,
          }, !heardContexts.has(JSON.stringify([tonic, scale, octave])))
          break
        }
        case 'interval':
          data = intervalRound({ start: settings.start.trim() || undefined, direction: settings.direction,
            intervals: (Object.keys(intervalOptions) as IntervalName[]).filter(id => !settings.excludedIntervals.includes(id)) })
          break
        case 'memory': {
          const length = advance && exercise?.data.kind === 'memory' && exercise.data.settings.length === settings.length
            ? Math.min(settings.length + 1, 8) : settings.length
          if (length !== settings.length) setSettings({ ...settings, length })
          data = melodicMemory({ ...tonality, length })
          break
        }
        case 'intruder':
          data = intruderNote(tonality)
          break
        case 'chord':
          data = chordRound({ root: settings.root.trim() || undefined, arpeggiated: settings.arpeggiated,
            qualities: (Object.keys(chordQualities) as ChordQuality[]).filter(id => !settings.excludedQualities.includes(id)) })
          break
        case 'tonic':
          data = findTonic({ mode: settings.tonicMode, model: settings.tonicModel })
          break
      }
      setNumber(number + 1)
      setExercise({ id: crypto.randomUUID(), data, number: number + 1 })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Falha na geração do exercício.')
    }
  }

  return <div className="training-layout">
    <section className="panel">
      <div className="panel-heading"><span className="icon-tile"><ListChecks size={20}/></span><div>
        <h2>Configurar exercício</h2><p>{selected.skill} · {selected.goal}</p>
      </div></div>
      <div className="fields"><Select label="Modalidade" value={kind} change={value => { clear(); setKind(value as Modality) }}>
        {skills.map(skill => <optgroup label={skill} key={skill}>{kinds.filter(id => modalities[id].skill === skill)
          .map(id => <option key={id} value={id}>{modalities[id].name}</option>)}</optgroup>)}
      </Select></div>
      <details className="training-settings">
        <summary>Configurações de {selected.name.toLowerCase()}</summary>
        <TrainingSettings {...{ kind, settings, change }}/>
      </details>
      <button className="button primary" onClick={() => generate()}><RotateCw size={16}/> Novo exercício</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    {exercise ? <Round key={exercise.id} id={exercise.id} round={exercise.data} audio={audio} number={exercise.number}
      next={advance => generate(advance)} onContext={key => heardContexts.add(key)}/> :
      <section className="panel empty"><Headphones size={28}/><h2>{selected.name}</h2><p>Gere um exercício para começar a ouvir.</p></section>}
  </div>
}
