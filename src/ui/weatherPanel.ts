import { seasonTemperature, seasonWeather, yearDate } from "../core/season";
import type { Viewport } from "../render/viewport";
import type { I18n } from "./i18n";
import { svgIcon } from "./icons";

/** Times of year behind the four season buttons. */
const SEASONS = [
  ["spring", 0.315],
  ["summer", 0.5],
  ["autumnSeason", 0.79],
  ["winter", 0.97],
] as const;

/** The spring button of a tree with flowers shows it in full bloom. */
const IN_BLOOM = 0.28;

/** Rain and snow behind the weather buttons. */
const PRESETS = [
  ["clear", 0, 0],
  ["drizzle", 0.18, 0],
  ["downpour", 1, 0],
  ["lightSnow", 0, 0.3],
  ["heavySnow", 0, 0.95],
] as const;

/** Length of a played year in seconds, and how much faster weather builds up and clears meanwhile. */
const YEAR_SECONDS = 60;
const YEAR_PACE = 2.4;

/** Season and weather controls. Nothing here is active until the user touches it. */
export class WeatherPanel {
  private auto = false;
  private rain = 0;
  private snow = 0;
  private readonly host: HTMLElement;
  private readonly viewport: Viewport;
  private readonly i18n: I18n;
  /** Called when the seasons take over from the summer tree. */
  private readonly onSeasons: () => void;
  private readonly blooms: () => boolean;
  private dragging = false;
  /** The season was picked for the tree, and the user has not chosen one since. */
  private greeted = false;

  constructor(host: HTMLElement, viewport: Viewport, i18n: I18n, onSeasons: () => void, blooms: () => boolean) {
    this.host = host;
    this.viewport = viewport;
    this.i18n = i18n;
    this.onSeasons = onSeasons;
    this.blooms = blooms;
    host.addEventListener("click", (ev) => this.onClick(ev));
    host.addEventListener("input", (ev) => this.onInput(ev));
    host.addEventListener("change", () => (this.dragging = false));
  }

  /** Start from the page address, for example `?year=0.8&rain=0.5`. */
  boot(query: URLSearchParams): void {
    const read = (key: string): number | null => {
      const value = Number(query.get(key));
      return query.get(key) && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
    };
    const year = read("year");
    if (year !== null) this.setYear(year);
    this.rain = read("rain") ?? 0;
    this.snow = read("snow") ?? 0;
    this.applyWeather();
  }

  render(): void {
    const { i18n } = this;
    const slider = (id: string): string =>
      `<div class="wx-slider"><label for="wx-${id}">${i18n.t(id)}</label><input type="range" id="wx-${id}" data-wx="${id}" min="0" max="1" step="0.01" /><output data-out="${id}"></output></div>`;
    this.host.innerHTML = `
      <section class="wx-group">
        <div class="wx-head"><h3>${i18n.t("seasons")}</h3><span class="wx-date" data-out="date"></span></div>
        <div class="wx-chips wx-seasons">${SEASONS.map(([id]) => `<button data-season="${id}">${svgIcon(id)}<span>${i18n.t(id)}</span></button>`).join("")}</div>
        <div class="wx-year">
          <input type="range" data-wx="year" min="0" max="0.999" step="0.001" aria-label="${i18n.t("timeOfYear")}" />
          <div class="wx-months" aria-hidden="true">${[1, 3, 5, 7, 9, 11].map((m) => `<span>${i18n.t(`m${m}`)}</span>`).join("")}</div>
        </div>
        <button class="wx-play" data-act="play"><span data-out="play"></span></button>
        <button class="wx-switch" data-act="auto" role="switch"><span>${i18n.t("autoWeather")}</span><i></i></button>
        <button class="wx-plain" data-act="off">${i18n.t("seasonsOff")}</button>
      </section>
      <section class="wx-group">
        <div class="wx-head"><h3>${i18n.t("weather")}</h3></div>
        <div class="wx-chips wx-presets">${PRESETS.map(([id]) => `<button data-preset="${id}">${svgIcon(id)}<span>${i18n.t(id)}</span></button>`).join("")}</div>
        ${slider("rain")}
        ${slider("snow")}
        <p class="wx-note" data-out="state"></p>
      </section>`;
    this.sync();
  }

  /** A tree that is known for its flowers starts out in bloom, unless the user is at some time of year already. */
  greet(famous: boolean): void {
    if (famous && this.viewport.yearTime === null) {
      this.setYear(IN_BLOOM);
      this.greeted = true;
      this.sync();
    } else if (!famous && this.greeted) this.leaveSeasons();
  }

  /** Give the tree its plain summer leaves back. */
  leaveSeasons(): void {
    this.auto = this.greeted = false;
    this.viewport.setYear(null);
    this.applyWeather();
    this.sync();
  }

  /** Call once per frame. */
  update(): void {
    const { viewport } = this;
    if (this.auto && viewport.yearTime !== null) {
      const { rain, snow } = seasonWeather(viewport.yearTime);
      this.rain = rain;
      this.snow = snow;
      this.applyWeather();
    }
    if (this.host.offsetParent !== null) this.sync();
  }

  private setYear(time: number): void {
    this.greeted = false;
    if (this.viewport.yearTime === null) this.onSeasons();
    this.viewport.setYear(time);
    this.applyWeather();
  }

  private applyWeather(): void {
    const year = this.viewport.yearTime;
    const usual = year === null ? 4 : seasonTemperature(year);
    // Snow asked for by hand stays on the ground even in July, until it stops falling.
    const temperature = this.snow > 0 && !this.auto ? Math.min(usual, -1) : usual;
    this.viewport.setWeather({ rain: this.rain, snow: this.snow, temperature, pace: this.viewport.yearPlaying ? YEAR_PACE : 1 });
  }

  private onClick(ev: Event): void {
    const button = (ev.target as HTMLElement).closest("button");
    if (!button) return;
    const { season, preset, act } = button.dataset;
    const { viewport } = this;
    if (season) this.setYear(season === "spring" && this.blooms() ? IN_BLOOM : SEASONS.find(([id]) => id === season)![1]);
    if (preset) {
      const [, rain, snow] = PRESETS.find(([id]) => id === preset)!;
      this.auto = false;
      this.rain = rain;
      this.snow = snow;
      this.applyWeather();
    }
    if (act === "play") {
      if (viewport.yearPlaying) viewport.pauseYear();
      else {
        if (viewport.yearTime === null) this.setYear(0.13);
        viewport.playYear(YEAR_SECONDS);
        this.greeted = false;
      }
      this.applyWeather();
    }
    if (act === "auto") {
      this.auto = !this.auto;
      if (this.auto && viewport.yearTime === null) this.setYear(0.5);
      this.greeted = false;
      if (!this.auto) this.rain = this.snow = 0;
      this.applyWeather();
    }
    if (act === "off") this.leaveSeasons();
    this.sync();
  }

  private onInput(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const value = Number(input.value);
    this.dragging = true;
    if (input.dataset.wx === "year") this.setYear(value);
    else {
      this.auto = false;
      if (input.dataset.wx === "rain") this.rain = value;
      if (input.dataset.wx === "snow") this.snow = value;
      this.applyWeather();
    }
    this.sync();
  }

  private sync(): void {
    const { host, viewport, i18n } = this;
    if (!host.firstElementChild) return;
    const year = viewport.yearTime;
    const text = (id: string, value: string): void => {
      const el = host.querySelector(`[data-out="${id}"]`)!;
      if (el.textContent !== value) el.textContent = value;
    };
    const range = (id: string, value: number): void => {
      const el = host.querySelector(`[data-wx="${id}"]`) as HTMLInputElement;
      if (!this.dragging || el !== document.activeElement) el.value = String(value);
      el.style.setProperty("--fill", `${value * 100}%`);
    };
    host.classList.toggle("wx-still", year === null);
    text("date", year === null ? i18n.t("seasonsIdle") : i18n.t("date", { m: i18n.t(`m${yearDate(year).month}`), d: yearDate(year).day }));
    range("year", year ?? 0.5);
    range("rain", this.rain);
    range("snow", this.snow);
    text("rain", `${Math.round(this.rain * 100)}%`);
    text("snow", `${Math.round(this.snow * 100)}%`);
    text("play", i18n.t(viewport.yearPlaying ? "pauseYear" : "playYear"));
    host.querySelectorAll<HTMLElement>("[data-season]").forEach((button, i) => {
      const next = [0.2, 0.42, 0.67, 0.92];
      const now = year === null ? -1 : year < next[0] || year >= next[3] ? 3 : year < next[1] ? 0 : year < next[2] ? 1 : 2;
      button.setAttribute("aria-pressed", String(i === now));
    });
    host.querySelectorAll<HTMLElement>("[data-preset]").forEach((button, i) => {
      button.setAttribute("aria-pressed", String(!this.auto && Math.abs(PRESETS[i][1] - this.rain) + Math.abs(PRESETS[i][2] - this.snow) < 0.01));
    });
    host.querySelector('[data-act="auto"]')!.setAttribute("aria-checked", String(this.auto));
    (host.querySelector('[data-act="off"]') as HTMLButtonElement).disabled = year === null;
    const state = viewport.weatherState;
    const share = (v: number): string => `${Math.round(v * 100)}%`;
    text("state", state ? i18n.t("weatherState", { wet: share(state.wet), snow: share(state.snowCover) }) : i18n.t("weatherIdle"));
  }
}
