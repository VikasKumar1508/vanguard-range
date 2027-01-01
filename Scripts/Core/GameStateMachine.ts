import type { GameStateId } from './types';

const ALLOWED_TRANSITIONS: Record<GameStateId, ReadonlyArray<GameStateId>> = {
  BOOT: ['LOADING', 'ERROR'],
  LOADING: ['MENU', 'PLAYING', 'ERROR'],
  MENU: ['PLAYING', 'LOADING', 'ERROR'],
  PLAYING: ['PAUSED', 'VICTORY', 'DEFEAT', 'MENU', 'ERROR'],
  PAUSED: ['PLAYING', 'MENU', 'ERROR'],
  VICTORY: ['PLAYING', 'MENU', 'ERROR'],
  DEFEAT: ['PLAYING', 'MENU', 'ERROR'],
  ERROR: ['MENU', 'LOADING'],
};

export type StateChangeListener = (next: GameStateId, prev: GameStateId) => void;

export class GameStateMachine {
  private current: GameStateId = 'BOOT';
  private listeners = new Set<StateChangeListener>();

  get state(): GameStateId {
    return this.current;
  }

  canTransition(next: GameStateId): boolean {
    return ALLOWED_TRANSITIONS[this.current].includes(next);
  }

  transition(next: GameStateId): boolean {
    if (this.current === next) return false;
    if (!this.canTransition(next)) {
      throw new Error(`Invalid game state transition: ${this.current} -> ${next}`);
    }
    const prev = this.current;
    this.current = next;
    for (const listener of Array.from(this.listeners)) {
      listener(next, prev);
    }
    return true;
  }

  onChange(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  clearListeners(): void {
    this.listeners.clear();
  }
}
