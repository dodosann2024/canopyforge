/** What should fall, and how fast things change. */
export interface WeatherOptions {
  /** 0 dry, 0.2 drizzle, 1 downpour. */
  rain: number;
  /** 0 none, 1 heavy snowfall. */
  snow: number;
  /** Air temperature in °C. Warmer air melts snow faster. */
  temperature: number;
  /** Multiplies how fast things get wet, dry, build up and melt. */
  pace: number;
}

/** What the weather currently looks like. Everything is 0..1 except the temperature. */
export interface WeatherState {
  /** Rain falling right now. Eases toward the requested value. */
  rain: number;
  /** Snow falling right now. */
  snow: number;
  /** Water film on leaves, bark and ground. */
  wet: number;
  /** Standing water on the ground. */
  puddles: number;
  /** Snow lying on the ground. */
  snowCover: number;
  /** Cloud cover. */
  overcast: number;
  /** Air temperature in °C. */
  temperature: number;
  /** Rate at which lying snow disappears, per second. */
  melt: number;
}

/** Dry and clear, 4 °C. */
export const CALM_WEATHER: WeatherOptions = { rain: 0, snow: 0, temperature: 4, pace: 1 };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Slow side of the weather: it takes a while to get wet, to dry, to build up snow and to melt it. */
export class WeatherModel {
  /** What was asked for. */
  readonly options: WeatherOptions = { ...CALM_WEATHER };
  /** What the weather looks like now. Updated in place. */
  readonly state: WeatherState = { rain: 0, snow: 0, wet: 0, puddles: 0, snowCover: 0, overcast: 0, temperature: CALM_WEATHER.temperature, melt: 0 };

  /** Change what falls. The state follows gradually. */
  set(options: Partial<WeatherOptions>): void {
    const o = this.options;
    if (options.rain !== undefined) o.rain = clamp01(options.rain);
    if (options.snow !== undefined) o.snow = clamp01(options.snow);
    if (options.temperature !== undefined) o.temperature = options.temperature;
    if (options.pace !== undefined) o.pace = Math.max(0, options.pace);
  }

  /** Nothing is falling and every trace has gone. */
  get idle(): boolean {
    const { options: o, state: s } = this;
    return o.rain + o.snow === 0 && s.rain + s.snow + s.wet + s.puddles + s.snowCover + s.overcast < 0.004;
  }

  /** Clear at once, or jump to `state`. */
  reset(state: Partial<WeatherState> = {}): void {
    Object.assign(this.state, { rain: 0, snow: 0, wet: 0, puddles: 0, snowCover: 0, overcast: 0, melt: 0 }, state);
  }

  /** Advance by `dt` seconds and return the state. */
  step(dt: number): WeatherState {
    const { options: o, state: s } = this;
    const real = Math.min(Math.max(dt, 0), 0.25);
    const h = real * o.pace;
    const ease = (now: number, goal: number, seconds: number): number => now + (goal - now) * (1 - Math.exp(-h / seconds));
    s.temperature = o.temperature;
    s.rain = settle(ease(s.rain, o.rain, 1.6), o.rain);
    s.snow = settle(ease(s.snow, o.snow, 1.6), o.snow);

    const warmth = clamp01((o.temperature + 1) / 14);
    // Fresh snowfall outweighs melting unless the air is warm.
    s.melt = (0.026 + 0.09 * warmth) * (1 - 0.92 * clamp01(s.snow * 6) * (1 - warmth)) + s.rain * 0.12;
    s.snowCover = clamp01(s.snowCover + h * (s.snow * 0.04 - (s.snowCover > 0 ? s.melt : 0)));

    // Melting snow keeps things damp.
    const soak = Math.max(s.rain, s.snowCover > 0.01 && s.snow < 0.05 ? 0.32 : 0);
    const film = clamp01(Math.sqrt(soak) * 1.08);
    s.wet = film > s.wet ? s.wet + (film - s.wet) * (1 - Math.exp(-h * (0.05 + soak * 0.4))) : settle(ease(s.wet, film, 17), film);
    const pool = clamp01((s.rain - 0.16) * 1.45);
    s.puddles = pool > s.puddles ? s.puddles + (pool - s.puddles) * (1 - Math.exp(-h * (0.03 + s.rain * 0.09))) : settle(ease(s.puddles, pool, 24), pool);

    const cloud = Math.max(o.rain > 0 ? 0.5 + 0.5 * Math.sqrt(o.rain) : 0, o.snow > 0 ? 0.55 + 0.25 * o.snow : 0);
    s.overcast = settle(ease(s.overcast, cloud, cloud > s.overcast ? 3.5 : 9), cloud);
    return s;
  }
}

function settle(value: number, goal: number): number {
  return Math.abs(value - goal) < 0.002 ? goal : value;
}
