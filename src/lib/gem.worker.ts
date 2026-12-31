import { advise, type GemState, type Goal, type Grade, type Option } from './gem';

export interface Request { id: number; state: GemState; offered: Option[]; goal: Goal; grade: Grade }

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, state, offered, goal, grade } = e.data;
  self.postMessage({ id, advice: advise(state, offered, goal, grade) });
};
