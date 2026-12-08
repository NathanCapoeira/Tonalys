import { summarize } from '../engines/learning'
import { useLearning } from '../store'
import { modalities, type Modality } from '../engines/training'

export function History() {
  const { attempts, sessions, error } = useLearning()
  const stats = summarize(attempts)
  return <section className="panel history training-history">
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
      <h3>Tentativas recentes</h3>
      <ul>{attempts.slice(0, 12).map(attempt => {
        const modality = attempt.modality && Object.hasOwn(modalities, attempt.modality) ? modalities[attempt.modality as Modality].name : attempt.skill
        const settings = attempt.settings
        const context = [settings?.tonic, settings?.scale, settings?.direction,
          settings?.octave === undefined ? undefined : `oitava ${settings.octave}`].filter(value => typeof value === 'string').join(' · ')
        return <li key={attempt.id}><div>{modality}<small className="settings-line">
          {new Date(attempt.time).toLocaleString('pt-BR')}{context && ` · ${context}`}
          {attempt.durationMs !== undefined && ` · ${Math.round(attempt.durationMs / 1000)} s`}
        </small></div><strong>{attempt.correct ? 'Acerto' : 'Erro'}</strong></li>
      })}</ul>
      <h3>Sessões</h3>
      <ul>{sessions.map(session => <li key={session.id}>{new Date(session.startedAt).toLocaleString('pt-BR')}
        <strong>{attempts.filter(attempt => attempt.sessionId === session.id).length} tentativa(s)</strong></li>)}</ul>
    </>}
  </section>
}
