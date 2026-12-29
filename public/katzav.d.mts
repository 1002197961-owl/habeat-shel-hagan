export interface RhythmGuide {
  cue(color: string, symbol: string): void
  prepare(ms: number): void
  strike(color: string, symbol: string): void
  react(kind: 'correct' | 'hint' | 'heard' | 'success', color: string, symbol: string): void
  speak(level: (() => number) | null, round?: () => number, shape?: () => Record<string,number>): void
  wait(): void
  reset(): void
  destroy(): void
}
export function mountKatzav(host: HTMLElement): RhythmGuide
