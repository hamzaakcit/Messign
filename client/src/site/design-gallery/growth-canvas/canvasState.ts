import type { Channel, Goal } from './copy';

export const goalChannels: Record<Goal, readonly Channel[]> = {
  recovery: ['email', 'sms', 'whatsapp', 'push'],
  social: ['instagram', 'facebook'],
  loyalty: ['email', 'whatsapp'],
  onsite: ['popup'],
};

export interface CanvasState {
  goal: Goal;
  channel: Channel;
  complete: boolean;
}
type CanvasAction =
  | { type: 'goal'; goal: Goal }
  | { type: 'channel'; channel: Channel }
  | { type: 'simulate' }
  | { type: 'reset' };

export const initialCanvas: CanvasState = { goal: 'recovery', channel: 'email', complete: false };

export function canvasReducer(state: CanvasState, action: CanvasAction): CanvasState {
  switch (action.type) {
    case 'goal':
      return state.goal === action.goal
        ? state
        : { goal: action.goal, channel: goalChannels[action.goal][0]!, complete: false };
    case 'channel':
      return action.channel !== state.channel && goalChannels[state.goal].includes(action.channel)
        ? { ...state, channel: action.channel, complete: false }
        : state;
    case 'simulate':
      return state.complete ? state : { ...state, complete: true };
    case 'reset':
      return { ...state, complete: false };
  }
}
