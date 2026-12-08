import { useId, useState } from 'react'
import { Piano } from 'lucide-react'
import { midiToNote, piano } from '../engines/music'
import { Select } from './controls'

interface KeyboardProps {
  active: readonly number[]
  low?: number
  high?: number
  onNote?: (midi: number) => void
  description?: string
  result?: { expected: readonly number[]; given?: number }
}

export function PianoKeyboard({ active, low = piano.min, high = piano.max, onNote, description, result }: KeyboardProps) {
  const heading = useId()
  const firstOctave = midiToNote(low).octave
  const lastOctave = midiToNote(high).octave
  const span = high - low > 24 ? 1 : Math.max(1, Math.ceil((high - (firstOctave + 1) * 12) / 12))
  const [selected, setSelected] = useState<number>()
  const initial = 4 >= firstOctave && 4 <= lastOctave && high - low > 24 ? 4 : firstOctave
  const preferred = selected ?? initial
  const width = selected === undefined ? span : 1
  const base = (preferred + 1) * 12
  const emphasis = active[0] ?? (selected === undefined ? result?.expected[0] : undefined)
  const octave = emphasis !== undefined && (emphasis < base || emphasis > base + width * 12)
    ? midiToNote(emphasis).octave : preferred
  const [labels, setLabels] = useState(true)
  const first = Math.max(piano.min, (octave + 1) * 12)
  const last = Math.min(piano.max, (octave + 1 + width) * 12)
  const notes = Array.from({ length: last - first + 1 }, (_, index) => midiToNote(first + index))
  const white = notes.filter(note => !note.pitchClass.includes('#'))

  return <section className="panel keyboard-panel" aria-labelledby={heading}>
    <div className="panel-heading split">
      <span className="icon-tile"><Piano size={20}/></span>
      <div><h2 id={heading}>Teclado virtual</h2><p>{description ?? 'Toque as teclas para ouvir a altura de cada nota.'}</p></div>
      <label className="key-label-toggle"><input type="checkbox" checked={labels} onChange={event => setLabels(event.target.checked)}/> Mostrar notas</label>
      <Select label="Oitava do teclado" value={selected ?? ''} change={value => setSelected(value === '' ? undefined : +value)}>
        <option value="">{span === 1 ? `Oitava ${initial}` : `Oitavas ${initial}–${Math.min(8, initial + span)}`}</option>
        {Array.from({ length: Math.min(8, lastOctave + 1) - Math.max(0, firstOctave - 1) + 1 }, (_, index) => Math.max(0, firstOctave - 1) + index)
          .filter(value => value !== initial || span > 1).map(value => <option key={value} value={value}>Oitava {value}</option>)}
      </Select>
    </div>
    {octave !== preferred && <p className="keyboard-octave">Oitava em exibição: {octave}</p>}
    <div className="keyboard-scroll">
      <div className="keyboard" role="group" aria-label="Teclas do piano" style={{ minWidth: white.length * 31 }}>
        {notes.map(note => {
          const black = note.pitchClass.includes('#')
          const expected = result?.expected.includes(note.midi)
          const given = result?.given === note.midi && !expected
          const feedback = expected ? ', resposta correta' : given ? ', resposta escolhida' : ''
          return <button key={note.midi} aria-label={`Tecla ${note.name}${feedback}`}
            aria-disabled={!onNote || undefined}
            className={`key ${black ? 'black' : 'white'} ${active.includes(note.midi) ? 'lit' : ''} ${expected ? 'key-correct' : given ? 'key-incorrect' : ''}`}
            style={black ? { left: `${white.filter(key => key.midi < note.midi).length / white.length * 100}%`, width: `${58 / white.length}%` } : undefined}
            onClick={() => onNote?.(note.midi)}>
            {expected ? <span aria-hidden="true">✓</span> : given ? <span aria-hidden="true">×</span> : null}
            {labels && <span aria-hidden="true">{note.name}</span>}
          </button>
        })}
      </div>
    </div>
  </section>
}
