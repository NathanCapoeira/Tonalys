import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, AudioLines, Layers3, Music2, Piano, Play } from 'lucide-react'
import { buildScale, isPianoNote, midiToNote, parseNote, pitchClasses, scales, tonics, transpose, type ScaleName } from '../engines/music'
import { intervalOptions, type IntervalName } from '../engines/exercises'
import { sequence } from '../engines/audio-plan'
import { Select, type PianoControls } from './controls'

const pretty = (note: string) => note.replaceAll('#', '♯').replaceAll('b', '♭')

export function TonalityFields({ tonic, scale, octave, setTonic, setScale, setOctave }: {
  tonic: string; scale: ScaleName; octave: number; setTonic(value: string): void;
  setScale(value: ScaleName): void; setOctave(value: number): void
}) {
  return <div className="fields three">
    <Select label="Tonalidade" value={tonic} change={setTonic}>{tonics.map(note => <option key={note} value={note}>{pretty(note)}</option>)}</Select>
    <Select label="Escala" value={scale} change={value => setScale(value as ScaleName)}>{Object.keys(scales).map(name => <option key={name}>{name}</option>)}</Select>
    <Select label="Oitava" value={octave} change={value => setOctave(+value)}>{[1, 2, 3, 4, 5, 6].map(value => <option key={value}>{value}</option>)}</Select>
  </div>
}

export function ScalePanel({ audio }: { audio: PianoControls }) {
  const [tonic, setTonic] = useState<string>('C')
  const [scale, setScale] = useState<ScaleName>('Maior')
  const [octave, setOctave] = useState(4)
  const notes = buildScale(tonic + octave, scale)
  const ascending = [...notes.map(note => note.midi), notes[0].midi + 12]
  return <section className="panel scale-panel" aria-labelledby="scale-heading">
    <div className="panel-heading"><span className="icon-tile"><Music2 size={20}/></span><div>
      <h2 id="scale-heading">Explorador de escalas</h2><p>Escolha uma tonalidade e ouça seus graus.</p>
    </div></div>
    <TonalityFields {...{ tonic, scale, octave, setTonic, setScale, setOctave }}/>
    <div className="note-heading"><h3>Notas e graus</h3><span>{notes.length} notas</span></div>
    <div className="note-grid">{notes.map((note, index) =>
      <button key={note.midi} className={`note-card ${index === 0 ? 'tonic' : ''}`} aria-label={`Tocar ${note.name}, grau ${note.degree}`}
        onClick={() => void audio.note(note.midi)}><strong>{pretty(note.pitchClass)}</strong><span>{note.degree}</span></button>
    )}</div>
    <div className="button-row">
      <button className="button primary" disabled={!ascending.every(isPianoNote)} onClick={() => void audio.play(sequence(ascending))}><ArrowUpRight size={17}/> Ascendente</button>
      <button className="button subtle" disabled={!ascending.every(isPianoNote)} onClick={() => void audio.play(sequence([...ascending].reverse()))}><ArrowDownRight size={17}/> Descendente</button>
    </div>
  </section>
}

export function Keyboard({ audio }: { audio: PianoControls }) {
  const [octave, setOctave] = useState(4)
  const first = octave === 0 ? 21 : (octave + 1) * 12
  const last = Math.min(108, (octave + 2) * 12)
  const notes = Array.from({ length: last - first + 1 }, (_, index) => midiToNote(first + index))
  const white = notes.filter(note => !note.pitchClass.includes('#'))
  const black = notes.filter(note => note.pitchClass.includes('#'))
  return <section className="panel keyboard-panel" aria-labelledby="keyboard-heading">
    <div className="panel-heading split"><span className="icon-tile"><Piano size={20}/></span><div>
      <h2 id="keyboard-heading">Teclado virtual</h2><p>Toque as teclas para ouvir a altura de cada nota.</p>
    </div><Select label="Oitava do teclado" value={octave} change={value => setOctave(+value)}>
      {Array.from({ length: 9 }, (_, value) => <option key={value} value={value}>Oitava {value}</option>)}
    </Select></div>
    <div className="keyboard" role="group" aria-label="Teclas do piano">
      {white.map(note => <button key={note.midi} aria-label={`Tecla ${note.name}`} className={`key white ${audio.active.includes(note.midi) ? 'lit' : ''}`}
        onClick={() => void audio.note(note.midi)}><span>{note.name}</span></button>)}
      {black.map(note => <button key={note.midi} aria-label={`Tecla ${note.name}`} className={`key black ${audio.active.includes(note.midi) ? 'lit' : ''}`}
        style={{ left: `${white.filter(key => key.midi < note.midi).length / white.length * 100}%`, width: `${58 / white.length}%` }}
        onClick={() => void audio.note(note.midi)}/>)}
    </div>
  </section>
}

const chords = { 'Maior': ['1P', '3M', '5P'], 'Menor': ['1P', '3m', '5P'], 'Diminuto': ['1P', '3m', '5d'], 'Dominante com sétima': ['1P', '3M', '5P', '7m'] }

export function PlaybackTools({ audio }: { audio: PianoControls }) {
  const [root, setRoot] = useState('C')
  const [interval, setInterval] = useState<IntervalName>('5P')
  const [direction, setDirection] = useState('ascending')
  const [chord, setChord] = useState<keyof typeof chords>('Maior')
  const name = root + '4'
  const target = transpose(name, (direction === 'descending' ? '-' : '') + interval)
  return <div className="tools-grid">
    <section className="panel">
      <div className="panel-heading"><span className="icon-tile"><AudioLines size={20}/></span><div><h2>Intervalos</h2><p>Compare duas alturas.</p></div></div>
      <div className="fields three">
        <Select label="Nota inicial" value={root} change={setRoot}>{pitchClasses.map(note => <option key={note}>{note}</option>)}</Select>
        <Select label="Intervalo" value={interval} change={value => setInterval(value as IntervalName)}>{Object.entries(intervalOptions).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select>
        <Select label="Direção" value={direction} change={setDirection}><option value="ascending">Ascendente</option><option value="descending">Descendente</option><option value="harmonic">Harmônico</option></Select>
      </div>
      <button className="button subtle" onClick={() => void audio.play(sequence([parseNote(name).midi, target.midi], { together: direction === 'harmonic' }))}><Play size={15}/> Ouvir intervalo</button>
    </section>
    <section className="panel">
      <div className="panel-heading"><span className="icon-tile"><Layers3 size={20}/></span><div><h2>Acordes</h2><p>Teste a polifonia do piano.</p></div></div>
      <div className="fields two">
        <Select label="Fundamental" value={root} change={setRoot}>{pitchClasses.map(note => <option key={note}>{note}</option>)}</Select>
        <Select label="Tipo de acorde" value={chord} change={value => setChord(value as keyof typeof chords)}>{Object.keys(chords).map(label => <option key={label}>{label}</option>)}</Select>
      </div>
      <button className="button subtle" onClick={() => void audio.play(sequence(chords[chord].map(value => transpose(name, value).midi), { together: true, duration: 0.8 }))}><Play size={15}/> Ouvir acorde</button>
    </section>
  </div>
}
