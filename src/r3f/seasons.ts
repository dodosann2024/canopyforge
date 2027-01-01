import { Wind, type WindControl } from "../index";
import { useSetting, type Live } from "./support";

/** Wind and time of year, the same for `<Tree>` and `<Forest>`. Changing them never grows anything again. */
export interface ClimateProps {
  /** Wind speed in m/s, direction, speed and gusts in detail, or the shared wind of `useWind`. */
  wind?: number | WindControl | Wind;
  /** Time of year from 0 for 1 January to 1 for 31 December. `null` or nothing is plain summer. */
  year?: number | null;
  /** Let the year run by itself: the length of a year in seconds. Starts at `year`, and 0 pauses. */
  playYear?: number;
  /** Colour only: 0 summer, 1 late autumn. Has no effect while a time of year is set. */
  season?: number;
}

interface Climate {
  setWind(control: WindControl | Wind): void;
  setYear(time: number | null): void;
  playYear(seconds?: number, options?: { from?: number; loop?: boolean }): void;
  pauseYear(): void;
  setSeason(season: number): void;
}

const BREEZE: WindControl = { enabled: true, direction: [1, 0, 0.22], strength: 3.2, curve: null };

export function useClimate<T extends Climate>(live: Live<T>, { wind, year, playYear, season }: ClimateProps): void {
  const blow = (plant: T, value: number | WindControl | Wind): void => plant.setWind(value instanceof Wind ? value : { ...BREEZE, ...(typeof value === "number" ? { strength: value } : value) });
  useSetting(live, wind, BREEZE, blow, wind instanceof Wind ? wind : JSON.stringify(wind));
  const time = year === undefined && playYear === undefined ? undefined : { year: year ?? null, playYear };
  useSetting(live, time, { year: null, playYear: undefined }, (plant, { year: at, playYear: seconds }) => {
    if (seconds) plant.playYear(seconds, at === null ? {} : { from: at });
    else if (seconds === 0 && at === null) plant.pauseYear();
    else plant.setYear(at);
  });
  useSetting(live, season, 0, (plant, value) => plant.setSeason(value));
}
