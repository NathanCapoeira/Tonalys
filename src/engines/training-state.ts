import type { PerformancePhase } from './audio-plan'

export type TrainingState = PerformancePhase | 'idle' | 'loading' | 'awaitingAnswer' |
  'correct' | 'incorrect' | 'completed' | 'cancelled' | 'error'

type RestingState = 'idle' | 'awaitingAnswer' | 'correct' | 'incorrect'
export type TrainingAction =
  | { type: 'start' | 'cancel' | 'failure' | 'complete' }
  | { type: 'frame'; phase: PerformancePhase }
  | { type: 'finish'; to: RestingState }
  | { type: 'answer'; correct: boolean }

const playing = new Set<TrainingState>(['loading', 'playingScale', 'playingTonic', 'playingMystery', 'playingComparison'])
export const isPlaying = (state: TrainingState) => playing.has(state)

export function transition(current: TrainingState, action: TrainingAction): TrainingState {
  switch (action.type) {
    case 'start': return !isPlaying(current) && current !== 'completed' ? 'loading' : current
    case 'frame': return isPlaying(current) ? action.phase : current
    case 'finish': return isPlaying(current) ? action.to : current
    case 'failure': return isPlaying(current) ? 'error' : current
    case 'cancel': return isPlaying(current) ? 'cancelled' : current
    case 'answer': return current === 'awaitingAnswer' ? (action.correct ? 'correct' : 'incorrect') : current
    case 'complete': return current === 'correct' || current === 'incorrect' ? 'completed' : current
  }
}
