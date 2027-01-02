import { forestTrees, type ForestPlan } from "../core/forest";
import type { GrowReply } from "../core/growWorker";
import type { GrowResult, Quality, SpeciesId } from "../core/types";
import { demoForest, type Viewport } from "../render/viewport";
import type { I18n } from "./i18n";
import { svgIcon } from "./icons";

const COUNTS = [50, 200, 500, 1000];
/** Most trees the page address may ask for. */
const MAX_COUNT = 5000;
/** Trees that keep the chosen one company. */
const COMPANIONS: [SpeciesId, number][] = [["birch", 2], ["pine", 1], ["sycamore", 1]];
/** The newer presets grow among others of their kind. */
const OWN_COMPANIONS: Partial<Record<SpeciesId, [SpeciesId, number][]>> = {
  maple: [["silverBirch", 2], ["spruce", 1]],
  cherry: [["maple", 1], ["boxwood", 1.5]],
  silverBirch: [["spruce", 1.5], ["shrub", 1.5]],
  weepingWillow: [["silverBirch", 1], ["shrub", 2]],
  spruce: [["silverBirch", 1.5], ["shrub", 1.5]],
  palm: [["shrub", 2]],
  shrub: [["boxwood", 2], ["silverBirch", 1]],
  boxwood: [["shrub", 2], ["cherry", 1]],
  grandSakura: [["maple", 3], ["boxwood", 4]],
  ancientSakura: [["maple", 3], ["boxwood", 4]],
  // A few of them rise out of a common forest.
  worldTree: [["maple", 60], ["silverBirch", 50]],
};

export interface ForestModeHost {
  quality: () => Quality;
  species: () => SpeciesId;
  /** Growing and building, 0 to 1, or null when done. */
  loading: (progress: number | null) => void;
  /** Called before the forest takes over, and after every change of mode or count. */
  enter: () => void;
  changed: () => void;
}

/** The switch between one tree and a forest, and the number of trees. */
export class ForestMode {
  /** Trees asked for, null while there is a single tree. */
  count: number | null = null;
  private readonly viewport: Viewport;
  private readonly i18n: I18n;
  private readonly host: ForestModeHost;
  private readonly modes = document.createElement("div");
  private readonly counts = document.createElement("div");
  private workers: Worker[] = [];
  private grown: { key: string; results: GrowResult[] } | null = null;
  private busy = false;

  constructor(parent: HTMLElement, viewport: Viewport, i18n: I18n, host: ForestModeHost) {
    this.viewport = viewport;
    this.i18n = i18n;
    this.host = host;
    this.modes.className = "mode-switch";
    this.counts.className = "forest-count";
    for (const bar of [this.modes, this.counts]) bar.setAttribute("role", "group");
    parent.append(this.modes, this.counts);
    this.modes.addEventListener("click", (ev) => {
      const mode = (ev.target as HTMLElement).closest("button")?.dataset.mode;
      if (mode === "tree") this.close();
      if (mode === "forest" && this.count === null) this.open(200);
    });
    this.counts.addEventListener("click", (ev) => {
      const count = Number((ev.target as HTMLElement).closest("button")?.dataset.count);
      if (count > 0 && count !== this.count) this.open(count);
    });
  }

  /** Read `?forest=300`. */
  static asked(query: URLSearchParams): number | null {
    if (!query.has("forest")) return null;
    const count = Math.round(Number(query.get("forest")));
    return count > 0 ? Math.min(MAX_COUNT, count) : 200;
  }

  render(): void {
    const { i18n } = this;
    this.modes.setAttribute("aria-label", i18n.t("mode"));
    this.modes.innerHTML = (["tree", "forest"] as const).map((id) => `<button data-mode="${id}">${svgIcon(id)}<span>${i18n.t(id === "tree" ? "singleTree" : "forest")}</span></button>`).join("");
    this.counts.setAttribute("aria-label", i18n.t("treeCount"));
    this.counts.innerHTML = `<span>${i18n.t("treeCount")}</span>${COUNTS.map((n) => `<button data-count="${n}">${n}</button>`).join("")}`;
    this.sync();
  }

  private sync(): void {
    const on = this.count !== null;
    this.counts.classList.toggle("hidden", !on || this.busy);
    this.modes.querySelectorAll<HTMLElement>("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.mode === "forest") === on)));
    this.counts.querySelectorAll<HTMLElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.count) === this.count)));
  }

  private plan(count: number): ForestPlan {
    const main = this.host.species();
    const others = (OWN_COMPANIONS[main] ?? COMPANIONS).filter(([species]) => species !== main).slice(0, 2);
    return demoForest(count, [{ species: main, weight: 5 }, ...others.map(([species, weight]) => ({ species, weight }))]);
  }

  open(count: number): void {
    const shown = this.viewport.forestStats !== null;
    this.stop();
    if (this.count === null) this.host.enter();
    this.count = count;
    const plan = this.plan(count);
    if (shown) {
      this.viewport.showForest(plan);
      this.finish();
      return;
    }
    const quality = this.host.quality();
    this.viewport.setQuality(quality);
    const key = `${this.host.species()}/${quality}`;
    if (this.grown?.key === key) this.build(plan, this.grown.results);
    else this.grow(plan, quality, key);
  }

  /** Back to the single tree. */
  close(): void {
    if (this.count === null) return;
    this.stop();
    this.count = null;
    this.viewport.leaveForest();
    this.finish();
  }

  /** Grow the different trees side by side, a few at a time. */
  private grow(plan: ForestPlan, quality: Quality, key: string): void {
    const trees = forestTrees(plan, quality);
    const results: GrowResult[] = [];
    const progress = trees.map(() => 0);
    let next = 0;
    let left = trees.length;
    this.wait(0);
    const threads = Math.min(trees.length, Math.max(1, (navigator.hardwareConcurrency || 4) - 1), quality === "mobile" ? 2 : 4);
    for (let t = 0; t < threads; t++) {
      const worker = new Worker(new URL("../core/growWorker.ts", import.meta.url), { type: "module" });
      this.workers.push(worker);
      const start = (): void => {
        if (next < trees.length) worker.postMessage({ id: next, params: trees[next++].params });
      };
      worker.onerror = () => this.close();
      worker.onmessage = ({ data }: MessageEvent<GrowReply>) => {
        // Later years have more branches to simulate and take longer.
        progress[data.id] = data.result ? 1 : ((data.year ?? 0) / trees[data.id].params.age) ** 2;
        this.wait((progress.reduce((a, b) => a + b, 0) / trees.length) * 0.9);
        if (!data.result) return;
        results[data.id] = data.result;
        start();
        if (--left > 0) return;
        this.stop();
        this.grown = { key, results };
        this.build(plan, results);
      };
      start();
    }
  }

  private build(plan: ForestPlan, results: GrowResult[]): void {
    const { count } = this;
    this.wait(0.95);
    // Building blocks the page for a moment, so let the message appear first.
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (this.count !== count || this.workers.length > 0) return;
        this.viewport.showForest(plan, results);
        this.finish();
      }, 0),
    );
  }

  private wait(progress: number): void {
    this.busy = true;
    this.host.loading(progress);
    this.sync();
  }

  private finish(): void {
    this.busy = false;
    this.host.loading(null);
    this.sync();
    this.host.changed();
  }

  private stop(): void {
    for (const worker of this.workers) worker.terminate();
    this.workers = [];
  }
}
