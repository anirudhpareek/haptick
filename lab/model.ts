import type { HapticEngine } from '../src';
type Method = 'control' | 'native' | 'audio' | 'adaptive';
export type Weight = 0 | 1 | 2;
export type Pair = { method: Method; weights: Weight[] };
function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function session(): Pair[] {
  const directions = shuffle([false, false, true, true]);
  const silent: Pair[] = directions.map((reverse) => ({
    method: 'native',
    weights: reverse ? [2, 0] : [0, 2],
  }));
  silent.push(
    { method: 'control', weights: [0, 0] },
    { method: 'control', weights: [2, 2] },
  );
  const sound: Pair[] = [];
  for (const method of ['audio', 'adaptive'] as const) {
    const pairs: Weight[][] = [
      [0, 1],
      [1, 2],
      [0, 2],
    ];
    const reverse = Math.random() < 0.5;
    pairs.forEach((weights, i) =>
      sound.push({
        method,
        weights: (i === 2) !== reverse ? weights.reverse() : weights,
      }),
    );
  }
  return [...shuffle(silent), ...shuffle(sound)];
}
export function profile(engine: HapticEngine, method: Method, w: Weight) {
  const adaptive = method === 'adaptive';
  const variable = method !== 'audio';
  return {
    checked: engine === 'switch' && variable && w === 0,
    ms: variable ? [15, 35, 60][w] : 35,
    // On vibration hardware let the motor carry the weight. On a switch
    // reinforce its single tick with a short, damped low-frequency layer.
    sound:
      method === 'audio' || adaptive
        ? {
            hz: adaptive && engine === 'vibrate' ? 940 : [1580, 960, 540][w],
            decay: adaptive && engine === 'vibrate' ? 12 : [9, 17, 28][w],
            body: adaptive && engine === 'switch' ? [0, 0.05, 0.12][w] : 0,
          }
        : null,
  };
}
