import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { Activity, AudioLines, ChartNoAxesColumnIncreasing, ChevronRight, FlaskConical, Headphones, Radio } from 'lucide-react'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource/jetbrains-mono/latin-500.css'
import { AudioPanel, usePiano } from './components/controls'
import { Keyboard, PlaybackTools, ScalePanel } from './components/scale-lab'
import { Training } from './components/training'
import { History } from './components/history'
import { useLearning } from './store'
import './style.css'

const pages = [
  { id: 'lab', name: 'Laboratório', icon: FlaskConical },
  { id: 'training', name: 'Exercícios', icon: Headphones },
  { id: 'history', name: 'Histórico', icon: ChartNoAxesColumnIncreasing },
] as const
type Page = typeof pages[number]['id']
const waveform = [12, 19, 34, 22, 48, 30, 74, 100, 58, 37, 68, 107, 76, 40, 96, 142, 114, 65, 42, 72, 105, 54, 32, 56, 80, 43, 22, 35, 19, 10]
const readPage = () => pages.find(item => '#' + item.id === window.location.hash)?.id ?? 'lab'

function App() {
  const [page, setPage] = useState<Page>(readPage)
  const audio = usePiano()
  const refresh = useLearning(state => state.refresh)
  useEffect(() => {
    void refresh()
    const navigate = () => { audio.stop(); setPage(readPage()) }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [refresh, audio.stop])
  const selected = pages.find(item => item.id === page)!
  return <div className="shell">
    <a className="skip" href="#main">Pular para o conteúdo</a>
    <aside className="sidebar">
      <a className="brand" href="#lab"><span className="brand-icon"><AudioLines size={23}/></span><span>Tonalys<small>ESTÚDIO MUSICAL</small></span></a>
      <nav aria-label="Navegação principal">
        <p className="nav-label">ESPAÇO DE TRABALHO</p>
        {pages.map(({ id, name, icon: Icon }) => <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>
          <Icon size={19}/><span>{name}</span>{page === id && <ChevronRight className="nav-arrow" size={15}/>}
        </a>)}
      </nav>
      <div className="sidebar-footer"><Radio size={17}/><div>Percepção auditiva<small>Laboratório local</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb"><Activity size={17}/><span>Estúdio</span><ChevronRight size={13}/><strong>{selected.name}</strong></div>
        <span className="indicator"><i className={audio.status === 'ready' ? 'on' : ''}/>{audio.status === 'ready' ? 'Piano pronto' : 'Áudio local'}</span>
      </header>
      <main id="main" className="content">
        {page === 'lab' ? <>
          <section className="hero"><div><span className="eyebrow"><AudioLines size={15}/> PERCEPÇÃO AUDITIVA</span>
            <h1>Laboratório musical</h1><p>Ouça. Compreenda. Crie.</p>
          </div><div className="waveform" aria-hidden="true">{waveform.map((height, index) =>
            <i key={index} style={{ height, opacity: 0.26 + 0.65 * Math.sin(Math.PI * index / waveform.length) }}/>)}</div></section>
          <div className="lab-grid"><ScalePanel audio={audio}/><AudioPanel audio={audio}/></div>
          <Keyboard audio={audio}/>
          <PlaybackTools audio={audio}/>
        </> : <>
          <section className="page-heading"><h1>{page === 'training' ? 'Exercícios de percepção' : 'Seu progresso'}</h1>
            <p>{page === 'training' ? 'Pratique percepção tonal, intervalos, memória, cromatismo e harmonia.' : 'Acompanhe suas tentativas neste dispositivo.'}</p></section>
          {page === 'training' ? <><Training audio={audio}/><div className="training-audio"><AudioPanel audio={audio}/></div></> : <History/>}
        </>}
        <footer className="footer"><span>Tonalys · Ouça. Compreenda. Crie.</span><a href="piano/CREDITOS.txt">Créditos do piano</a></footer>
      </main>
    </div>
  </div>
}

registerSW()
createRoot(document.getElementById('root')!).render(<App/>)
