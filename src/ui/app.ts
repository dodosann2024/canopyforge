import { applySpecies, clampParam, cloneParams, defaultParams, isSpeciesId, PARAM_LIMITS, paramApplies } from "../core/params";
import { SPECIES, SPECIES_IDS } from "../core/species";
import { QUALITY_BUDGET } from "../core/quality";
import type { GrowResult, LeafForm, Quality, SpeciesId, TreeParams, WindKeyframe } from "../core/types";
import { nextGustId, sampleWindCurve, windSpeedAt } from "../core/windclip";
import {
  CANOPY_EXT,
  createDocument,
  downloadBuffer,
  downloadText,
  parseDocument,
  serializeDocument,
} from "../io/canopy";
import { exportGlb } from "../io/glb";
import { Viewport } from "../render/viewport";
import type { GrowReply } from "../core/growWorker";
import { NARROW, readDevice } from "./device";
import { ForestMode } from "./forestMode";
import { I18n } from "./i18n";
import { svgIcon } from "./icons";
import { WeatherPanel } from "./weatherPanel";
import { DEFAULT_HEADING, vectorOf, WindDirControl } from "./windDir";
import { dragGust, hitGust, touchScale, type WindHit, type WindPlot } from "./windTouch";

type NumKey = Exclude<keyof TreeParams, "species" | "leafForm">;

const TREE_KEYS: NumKey[] = ["age", "seed"];
const TRUNK_KEYS: NumKey[] = ["addAngle", "addFork", "favorBright", "growLength", "bendMass"];
const ADV_KEYS: NumKey[] = [
  "detail",
  "addSideBranches",
  "addChance",
  "addChanceReduce",
  "addOnlyOnEnd",
  "addBudLife",
  "addRegenerate",
  "addTwist",
  "addHorizontal",
  "addUp",
  "favorEnd",
  "favorEndReduce",
  "favorRising",
  "growNodes",
  "thickenTips",
  "thickenTipsReduce",
  "thickenJoin",
  "thickenDeadwood",
  "turnRandom",
  "turnToLight",
  "turnUp",
  "turnToHorizon",
  "shadeArea",
  "shadeAreaDepth",
  "shadeAreaReduce",
];

const UNITS: Partial<Record<NumKey, string>> = {
  age: "y",
  addAngle: "°",
  growLength: "m",
  addBudLife: "y",
  addTwist: "°",
  thickenTips: "m",
  turnRandom: "°",
};

/** Tools of the compact toolbar and their labels. */
const COMPACT_TOOLS = [
  ["skeleton", "skeleton"],
  ["studio", "studio"],
  ["wind", "wind"],
  ["touch", "touchShort"],
  ["autumn", "autumnShort"],
  ["regrow", "regrowShort"],
  ["frame", "frameShort"],
  ["grid", "grid"],
  ["ruler", "ruler"],
];

/** Tools that only make sense for a single tree. */
const TREE_TOOLS = new Set(["skeleton", "leafy", "grid", "ruler", "regrow"]);

const isQuality = (value: string | null): value is Quality => value !== null && value in QUALITY_BUDGET;

/** Trees that people come to see in flower. */
const isSakura = (species: SpeciesId): boolean => species === "grandSakura" || species === "ancientSakura";

export function startApp(root: HTMLElement): void {
  const i18n = new I18n();
  const asked = new URLSearchParams(location.search).get("species") ?? "";
  let doc = createDocument(isSpeciesId(asked) ? defaultParams(asked) : undefined);
  let result: GrowResult | null = null;
  let growId = 0;
  let playingGrowth = false;
  let growthYear = 0;
  let windTime = 0;
  let windPlaying = true;
  let selectedGust: string | null = null;
  const device = readDevice();
  const narrow = matchMedia(NARROW);
  /** Phone and tablet layout. Desktop windows get it too once they are too small for the full one. */
  let compact = device.touch || narrow.matches;
  let sheetOpen = false;
  let tab = "details";
  let drag: null | { kind: "gust" | "scrub"; id?: string; ox: number; oy: number } = null;
  const logs: string[] = [];

  root.innerHTML = `
    <div class="shell">
      <div class="menubar" id="menubar"></div>
      <div class="toolbar" id="toolbar"></div>
      <div class="workspace">
        <div class="viewport-wrap" id="viewport">
          <div class="stats" id="stats"></div>
          <div class="ruler-label" id="rulerLabel"></div>
          <div class="touch-hint hidden" id="touchHint"></div>
          <div class="loading hidden" id="loading" role="status">
            <div class="loading-row"><span class="spinner"></span><span id="loadingText"></span></div>
            <div class="loading-bar"><i id="loadingBar"></i></div>
            <div class="loading-hint" id="loadingHint"></div>
          </div>
        </div>
        <aside class="side">
          <div class="tabs">
            <button data-tab="details" class="active"></button>
            <button data-tab="weather"></button>
            <button data-tab="log"></button>
            <button class="sheet-close" id="sheetClose">${svgIcon("close")}</button>
          </div>
          <div class="panel" id="details"></div>
          <div class="panel wx hidden" id="weather"></div>
          <div class="panel log hidden" id="log"></div>
        </aside>
      </div>
      <div class="timeline">
        <div class="tl-tools">
          <div class="rowbtns">
            <button id="playBtn" title="play"></button>
            <button id="addGust" title="add">+</button>
            <button id="loopBtn" title="loop">↻</button>
            <button id="delGust" title="delete">⌫</button>
          </div>
          <div class="gust-readout" id="gustReadout"></div>
        </div>
        <canvas class="tl-canvas" id="windCanvas"></canvas>
        <div class="tl-scale"><span id="stormLbl"></span><span id="windReadout"></span><span id="windyLbl"></span></div>
        <div class="wind-dir" id="windDir"></div>
      </div>
      <div class="status"><span id="statusLeft"></span><span id="statusRight"></span></div>
    </div>
    <input id="fileOpen" type="file" accept=".canopy,application/json" hidden />
  `;

  const viewportEl = root.querySelector("#viewport") as HTMLElement;
  const viewport = new Viewport(viewportEl, { lite: device.touch });
  const windDir = new WindDirControl(root.querySelector("#windDir") as HTMLElement, i18n, (heading) => {
    viewport.setWindDirection(vectorOf(heading));
  });
  viewport.setWindDirection(vectorOf(windDir.heading));
  const weather = new WeatherPanel(root.querySelector("#weather") as HTMLElement, viewport, i18n, () => {
    // The seasons bring their own autumn.
    autumnOn = false;
    viewport.setLeafFall(true, "occasional");
    syncTools();
  }, () => SPECIES[doc.params.species].blossom === true);
  let worker: Worker | null = null;

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;

  const quality = (): Quality => {
    const asked = new URLSearchParams(location.search).get("quality");
    return isQuality(asked) ? asked : device.quality;
  };
  const forest = new ForestMode(viewportEl, viewport, i18n, {
    quality,
    species: () => doc.params.species,
    loading: showLoading,
    enter: () => {
      if (playingGrowth) finishGrowth();
      // The single tree grows once it is asked for again.
      if (!result) growId++;
      worker?.terminate();
      worker = null;
    },
    changed: () => {
      if (forest.count === null && !result) requestGrow(true);
      else showStatus();
      syncTitle();
      syncTools();
      refreshStats();
    },
  });

  function log(msg: string): void {
    logs.unshift(`${new Date().toLocaleTimeString()}  ${msg}`);
    if (logs.length > 80) logs.pop();
    $("#log").textContent = logs.join("\n");
  }

  function requestGrow(animate: boolean): void {
    // Only the single tree shows what its parameters do.
    if (forest.count !== null) {
      result = null;
      forest.close();
      return;
    }
    const id = ++growId;
    showLoading(0);
    playingGrowth = animate;
    growthYear = 0;
    result = null;
    $("#statusLeft").textContent = i18n.t("growing");
    if (new URLSearchParams(location.search).get("view") !== "leafy") viewport.setLeafy(false);
    viewport.setQuality(quality());
    // A new worker per tree drops growth that is no longer wanted and hands its memory back.
    worker?.terminate();
    worker = new Worker(new URL("../core/growWorker.ts", import.meta.url), { type: "module" });
    worker.onerror = onGrowError;
    worker.onmessage = onGrown;
    worker.postMessage({ id, params: cloneParams(doc.params) });
    log(`${i18n.t("growing")} ${doc.params.species} seed=${doc.params.seed} age=${doc.params.age}`);
  }

  function onGrowError(err: ErrorEvent): void {
    log(`worker error: ${err.message}`);
    $("#statusLeft").textContent = err.message;
    showLoading(null);
  }

  function onGrown({ data }: MessageEvent<GrowReply>): void {
    if (data.id !== growId) return;
    const grown = data.result;
    if (!grown) {
      // Later years have more branches to simulate and take longer.
      showLoading(((data.year ?? 0) / doc.params.age) ** 2 * 0.9);
      return;
    }
    worker?.terminate();
    worker = null;
    const build = (): void => {
      if (data.id !== growId) return;
      result = grown;
      if (playingGrowth) viewport.playGrowth(result);
      else finishGrowth();
      showLoading(null);
    };
    if (!compact) return build();
    // Building the meshes blocks the page for a moment, so let the message appear first.
    showLoading(0.95);
    requestAnimationFrame(() => setTimeout(build, 0));
  }

  /** Growth progress from 0 to 1 over the viewport of the compact layout, null when done. */
  function showLoading(progress: number | null): void {
    $("#loading").classList.toggle("hidden", progress === null);
    $("#loading").classList.toggle("forest-loading", forest.count !== null);
    if (progress === null) return;
    $("#loadingText").textContent = i18n.t(progress < 0.95 ? "growing" : forest.count === null ? "building" : "buildingForest");
    $("#loadingBar").style.transform = `scaleX(${Math.max(0.03, progress)})`;
    $("#loadingHint").textContent = compact ? i18n.t("hintTouch") : "";
  }

  function finishGrowth(): void {
    if (!result) return;
    playingGrowth = false;
    viewport.setResult(result, doc.view.leafy);
    const boot = new URLSearchParams(location.search);
    if (boot.get("fall") === "autumn") {
      viewport.setLeafFall(true, "autumn");
      viewport.setSeason(Number(boot.get("season") ?? 0.72));
      if (boot.has("settle")) viewport.settleSeason();
    } else if (boot.has("season")) {
      viewport.setSeason(Number(boot.get("season")));
    }
    const growthParam = Number(boot.get("growth"));
    if (Number.isFinite(growthParam) && growthParam > 0) {
      // A light viewport has already dropped what earlier years need.
      viewport.clearTree();
      viewport.showGrowth(result, growthParam);
      viewport.setLeafy(boot.get("view") !== "skeleton");
      viewport.frameTree();
      growthYear = growthParam;
      playingGrowth = true;
      refreshStats();
    }
    showStatus();
    log(`${i18n.t("grownIn")} ${growTime(result)}, ${result.nodeCount} nodes, ${result.height.toFixed(1)} m`);
    refreshStats();
  }

  const growTime = ({ growMs: ms }: GrowResult): string => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);

  function showStatus(): void {
    if (forest.count !== null) {
      $("#statusLeft").textContent = `${i18n.t("forest")}   ${i18n.t("treesN", { n: viewport.forestStats?.trees ?? forest.count })}`;
      return;
    }
    if (!result) return;
    $("#statusLeft").textContent = playingGrowth
      ? `${i18n.t("yearN", { n: Math.max(1, Math.round(growthYear)) })}   ${result.age} ${i18n.t("years")}`
      : `${i18n.t("grownIn")} ${growTime(result)}   ${result.age} ${i18n.t("years")}`;
  }

  function refreshStats(): void {
    const stats = $("#stats");
    const many = viewport.forestStats;
    if (many) {
      const line = (key: string, value: number): string => `${i18n.t(key).padEnd(12, " ")}${value.toLocaleString()}`;
      const fps = `FPS ${frameTime > 0 ? Math.round(1 / frameTime) : "–"}`;
      const seen = [line("triangles", many.triangles + many.shadowTriangles), line("drawCalls", many.drawCalls + many.shadowDrawCalls)];
      stats.textContent = compact
        ? [fps, ...seen.map((text) => text.replace(/ +(?=\S+$)/, " "))].join("\n")
        : [`${i18n.t("forest").toUpperCase()}  ${i18n.t("treesN", { n: many.trees })}`, line("inView", many.visible), line("meshes", many.meshes.reduce((a, b) => a + b, 0)), line("impostors", many.impostors), ...seen, fps].join("\n");
      $("#rulerLabel").textContent = "";
      return;
    }
    if (!result) {
      stats.textContent = "";
      return;
    }
    const poly = viewport.getStats();
    if (compact) {
      const year = playingGrowth ? Math.min(Math.max(1, Math.round(growthYear)), result.age) : result.age;
      const height = playingGrowth ? result.heights[year] : result.height;
      const size = `${i18n.t("height")} ${height.toFixed(1)} m`;
      stats.textContent = playingGrowth
        ? `${i18n.t("yearN", { n: year })} / ${result.age}\n${size}`
        : `${size}\n${i18n.t("triangles")} ${poly.total.toLocaleString()}`;
      return;
    }
    if (playingGrowth || !doc.view.leafy) {
      const year = Math.min(Math.max(1, Math.round(growthYear)), result.age);
      stats.textContent =
        `${i18n.t("tree").toUpperCase()}\n${i18n.t("age").padEnd(12, " ")}${playingGrowth ? Math.max(1, Math.round(growthYear)) : result.age} ${i18n.t("years")}\n` +
        `${i18n.t("height").padEnd(12, " ")}${(playingGrowth ? result.heights[year] : result.height).toFixed(1)} m\n` +
        `${i18n.t("skeleton").toUpperCase()}\n${i18n.t("skeletonUnits").padEnd(12, " ")}${playingGrowth ? result.nodeCounts[year] : result.unitCount}\n` +
        `${i18n.t("nodes").padEnd(12, " ")}${playingGrowth ? result.nodeCounts[year] : result.nodeCount}`;
    } else {
      stats.textContent =
        `${i18n.t("tree").toUpperCase()}\n${i18n.t("age").padEnd(12, " ")}${result.age} ${i18n.t("years")}\n` +
        `${i18n.t("height").padEnd(12, " ")}${result.height.toFixed(1)} m\n` +
        `${i18n.t("polygons")}\n${i18n.t("wood").padEnd(12, " ")}${poly.wood.toLocaleString()}\n` +
        `${i18n.t("leaves").padEnd(12, " ")}${poly.leaves.toLocaleString()}\n` +
        `${i18n.t("total").padEnd(12, " ")}${poly.total.toLocaleString()}`;
    }
    $("#rulerLabel").textContent = `${result.height.toFixed(1)} m`;
    $("#rulerLabel").style.top = "18px";
  }

  function renderChrome(): void {
    const menus: [string, [string, () => void][]][] = [
      ["file", [
        ["newTree", () => { doc = createDocument(defaultParams(doc.params.species)); rebuildDetails(); requestGrow(true); }],
        ["open", () => $("#fileOpen").click()],
        ["save", saveDoc],
        ["exportGlb", () => void doExport()],
        ["exportAnimated", () => void doExportAnimated()],
      ]],
      ["edit", [["undo", () => { doc.params = defaultParams(doc.params.species); rebuildDetails(); requestGrow(true); }]]],
      ["view", [
        ["frame", () => viewport.frameTree()],
        ["studio", () => setEnv("studio")],
        ["outdoor", () => setEnv("outdoor")],
        ["leafy", () => setLeafy(true)],
        ["skeleton", () => setLeafy(false)],
      ]],
      ["window", [["details", () => showTab("details")], ["weather", () => showTab("weather")], ["log", () => showTab("log")]]],
      ["help", [["help", showHelp]]],
    ];
    const help: [string, () => void] = ["help", showHelp];
    if (compact) menus.splice(0, menus.length, ["menu", [...menus[0][1], ...menus[1][1], ["switchLang", switchLang], help]]);
    $("#menubar").innerHTML =
      menus.map(([name]) => `<div class="menu" data-menu="${name}"><button${name === "menu" ? ` aria-label="${i18n.t("menu")}">${svgIcon("menu")}` : `>${i18n.t(name)}`}</button><div class="menu-pop"></div></div>`).join("") +
      (compact
        ? `<span class="title" id="title"></span><button class="sheet-btn" id="weatherBtn" aria-label="${i18n.t("weather")}">${svgIcon("weather")}<span>${i18n.t("weather")}</span></button>` +
          `<button class="sheet-btn" id="sheetBtn">${svgIcon("sliders")}<span>${i18n.t("details")}</span></button>`
        : `<button class="tool" id="langBtn" style="margin-left:auto">${i18n.t("lang")}</button>` +
          `<span class="doc-name">${doc.name}</span>`);
    for (const [name, items] of menus) {
      const pop = root.querySelector(`[data-menu="${name}"] .menu-pop`)!;
      pop.innerHTML = items.map(([key], i) => `<button data-act="${name}-${i}">${i18n.t(key)}</button>`).join("");
      items.forEach(([, fn], i) => {
        pop.querySelector(`[data-act="${name}-${i}"]`)!.addEventListener("click", () => {
          fn();
          closeMenus();
        });
      });
    }
    if (compact) {
      $("#sheetBtn").addEventListener("click", () => toggleSheet("details"));
      $("#weatherBtn").addEventListener("click", () => toggleSheet("weather"));
    } else $("#langBtn").addEventListener("click", switchLang);
    $("#sheetClose").setAttribute("aria-label", i18n.t("close"));
    openSheet(sheetOpen);
    syncTitle();
    root.querySelectorAll(".menu > button").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const menu = (e.currentTarget as HTMLElement).parentElement!;
        const open = menu.classList.contains("open");
        closeMenus();
        if (!open) menu.classList.add("open");
      });
    });

    $("#toolbar").innerHTML = compact ? COMPACT_TOOLS.map(([id, key]) =>
      `<button class="tool" data-tool="${id}">${svgIcon(id)}<span>${i18n.t(key)}</span></button>`).join("") : [
      ["skeleton", "skeleton"],
      ["leafy", "leafy"],
      ["grid", "grid"],
      ["ruler", "ruler"],
      ["studio", "studio"],
      ["outdoor", "outdoor"],
      ["wind", "wind"],
      ["blur", "blur"],
      ["touch", "touch"],
      ["autumn", "autumn"],
      ["regrow", "regrow"],
      ["frame", "frame"],
    ].map(([id, key]) => `<button class="tool" data-tool="${id}" title="${i18n.t(key)}">${icon(id)}</button>`).join("");
    $("#toolbar").querySelectorAll("[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = (btn as HTMLElement).dataset.tool!;
        // The compact toolbar has one switch for each of these pairs.
        if (id === "skeleton") setLeafy(compact && !doc.view.leafy);
        if (id === "leafy") setLeafy(true);
        if (id === "grid") { gridOn = !gridOn; viewport.setGrid(gridOn); }
        if (id === "ruler") { rulerOn = !rulerOn; viewport.setRuler(rulerOn); }
        if (id === "studio") setEnv(compact && doc.view.environment === "studio" ? "outdoor" : "studio");
        if (id === "outdoor") setEnv("outdoor");
        if (id === "wind") { windOn = !windOn; viewport.setWindEnabled(windOn); }
        if (id === "blur") { blurOn = !blurOn; viewport.setMotionBlur(blurOn); }
        if (id === "touch") setTouch(!touchOn);
        if (id === "autumn") {
          weather.leaveSeasons();
          autumnOn = !autumnOn;
          viewport.setLeafFall(true, autumnOn ? "autumn" : "occasional");
          viewport.setSeason(autumnOn ? 0.82 : 0);
        }
        if (id === "regrow") {
          weather.leaveSeasons();
          autumnOn = false;
          viewport.regrowFoliage();
          viewport.setLeafFall(true, "occasional");
        }
        if (id === "frame") viewport.frameTree();
        syncTools();
      });
    });

    root.querySelectorAll(".tabs [data-tab]").forEach((btn) => {
      const id = (btn as HTMLElement).dataset.tab!;
      btn.textContent = i18n.t(id);
      btn.addEventListener("click", () => showTab(id));
    });
    $("#statusRight").textContent = i18n.t("hint");
    $("#touchHint").innerHTML = i18n.t(device.touch ? "touchHintFinger" : "touchHint");
    $("#stormLbl").textContent = i18n.t("storm");
    $("#windyLbl").textContent = i18n.t("windy");
    windDir.render();
    weather.render();
    forest.render();
    syncPlay();
    syncTools();
  }

  function switchLang(): void {
    i18n.toggle();
    renderChrome();
    rebuildDetails();
    refreshStats();
    if (forest.count !== null) showStatus();
  }

  function syncTitle(): void {
    if (compact && forest.count !== null) $("#title").textContent = `${i18n.t("forest")} · ${i18n.t("treesN", { n: forest.count })}`;
    else if (compact) $("#title").textContent = `${i18n.t(doc.params.species)} · ${doc.params.age} ${i18n.t("years")}`;
  }

  /** The selector keeps the play sign from turning into an emoji. */
  function syncPlay(): void {
    $("#playBtn").textContent = windPlaying ? "❚❚" : "▶\uFE0E";
  }

  /** The parameter panel: a bottom sheet in portrait, a drawer in landscape. */
  function openSheet(open: boolean): void {
    sheetOpen = open;
    root.querySelector(".shell")!.classList.toggle("sheet-open", open);
    root.querySelector("#sheetBtn")?.setAttribute("aria-expanded", String(open && tab !== "weather"));
    root.querySelector("#weatherBtn")?.setAttribute("aria-expanded", String(open && tab === "weather"));
  }

  function toggleSheet(to: "details" | "weather"): void {
    const showing = sheetOpen && (tab === "weather") === (to === "weather");
    showTab(to);
    openSheet(!showing);
  }

  function applyLayout(): void {
    root.querySelector(".shell")!.classList.toggle("compact", compact);
    document.documentElement.classList.toggle("compact-page", compact);
  }

  let gridOn = true;
  // There is no room beside the tree for the ruler on a phone, so it starts off there.
  let rulerOn = !compact;
  let windOn = true;
  let blurOn = true;
  let autumnOn = false;
  let touchOn = false;

  function icon(id: string): string {
    const map: Record<string, string> = {
      skeleton: "⌘",
      leafy: "❀",
      grid: "#",
      ruler: "↕",
      studio: "◐",
      outdoor: "☀",
      wind: "≋",
      blur: "◌",
      touch: svgIcon("touch"),
      autumn: "🍂",
      regrow: "↺",
      frame: "⛶",
    };
    return map[id] ?? "•";
  }

  function syncTools(): void {
    $("#toolbar").querySelectorAll("[data-tool]").forEach((btn) => {
      const id = (btn as HTMLElement).dataset.tool!;
      const on =
        (id === "leafy" && doc.view.leafy) ||
        (id === "skeleton" && !doc.view.leafy) ||
        (id === "grid" && gridOn) ||
        (id === "ruler" && rulerOn) ||
        (id === "studio" && doc.view.environment === "studio") ||
        (id === "outdoor" && doc.view.environment === "outdoor") ||
        (id === "wind" && windOn) ||
        (id === "blur" && blurOn) ||
        (id === "touch" && touchOn) ||
        (id === "autumn" && autumnOn);
      const idle = forest.count !== null && TREE_TOOLS.has(id);
      btn.classList.toggle("active", on && !idle);
      (btn as HTMLButtonElement).disabled = idle;
    });
  }

  function closeMenus(): void {
    root.querySelectorAll(".menu").forEach((m) => m.classList.remove("open"));
  }

  function showTab(next: string): void {
    tab = next;
    root.querySelectorAll(".tabs [data-tab]").forEach((b) => b.classList.toggle("active", (b as HTMLElement).dataset.tab === tab));
    $("#details").classList.toggle("hidden", tab !== "details");
    $("#weather").classList.toggle("hidden", tab !== "weather");
    $("#log").classList.toggle("hidden", tab !== "log");
    openSheet(sheetOpen);
  }

  function setEnv(env: "studio" | "outdoor"): void {
    doc.view.environment = env;
    viewport.setEnvironment(env);
    syncTools();
  }

  /** A ball to walk through the leaves, and taps that push them. */
  function setTouch(on: boolean): void {
    touchOn = on;
    viewport.setTouch(on);
    $("#touchHint").classList.toggle("hidden", !on);
    syncTools();
  }

  function setLeafy(leafy: boolean): void {
    doc.view.leafy = leafy;
    if (!playingGrowth) viewport.setLeafy(leafy);
    refreshStats();
    syncTools();
  }

  function showHelp(): void {
    const modal = document.createElement("div");
    modal.className = "help-modal";
    modal.innerHTML = `<div class="help-card"><h3>${i18n.t("app")}</h3><p>${i18n.t("helpBody")}</p>${compact ? `<p>${i18n.t("helpTouch")}</p>` : ""}<button id="helpClose">OK</button></div>`;
    modal.addEventListener("click", (e) => {
      if (e.target === modal || (e.target as HTMLElement).id === "helpClose") modal.remove();
    });
    document.body.appendChild(modal);
  }

  function formatValue(key: NumKey, value: number): string {
    const step = PARAM_LIMITS[key]?.step ?? 0.001;
    const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : step >= 0.001 ? 3 : 5;
    return value.toFixed(digits);
  }

  function rebuildDetails(): void {
    const panel = $("#details");
    const speciesOpts = SPECIES_IDS.map((id) => `<option value="${id}" ${doc.params.species === id ? "selected" : ""}>${i18n.t(id)}</option>`).join("");
    const leafOpts = (["cards", "needles", "clusters"] as LeafForm[])
      .map((id) => `<option value="${id}" ${doc.params.leafForm === id ? "selected" : ""}>${i18n.t(id)}</option>`)
      .join("");
    const rows = (keys: NumKey[]) =>
      keys.filter((key) => paramApplies(doc.params.species, key)).map((key) => {
        const unit = UNITS[key] ? ` ${UNITS[key]}` : "";
        const range = `min="${PARAM_LIMITS[key].min}" max="${PARAM_LIMITS[key].max}" step="${PARAM_LIMITS[key].step}"`;
        const slider = compact ? `<input type="range" data-slide="${key}" value="${doc.params[key]}" ${range} aria-label="${i18n.t(key)}" />` : "";
        return `<div class="row" data-key="${key}"><label>${i18n.t(key)}</label>${slider}<input type="number"${compact ? ' inputmode="decimal"' : ""} data-param="${key}" value="${formatValue(key, doc.params[key])}" step="${PARAM_LIMITS[key].step}" min="${PARAM_LIMITS[key].min}" max="${PARAM_LIMITS[key].max}" title="${unit}" /></div>`;
      }).join("");
    panel.innerHTML = `
      <div class="details-head">
        <h2>${i18n.t("tree")}  ${i18n.t(doc.params.species)}, ${doc.params.age} ${i18n.t("years")}</h2>
        <input class="search" id="paramSearch" placeholder="${i18n.t("search")}" />
      </div>
      <details class="group" open data-group="tree"><summary>${i18n.t("tree")}</summary>
        <div class="row" data-key="species"><label>${i18n.t("species")}</label><select data-param="species">${speciesOpts}</select></div>
        <div class="row" data-key="leafForm"><label>${i18n.t("leafForm")}</label><select data-param="leafForm">${leafOpts}</select></div>
        ${rows(TREE_KEYS)}
      </details>
      <details class="group" open data-group="trunk"><summary>${i18n.t("trunk")}</summary>${rows(TRUNK_KEYS)}</details>
      <details class="group" ${compact ? "" : "open"} data-group="advanced"><summary><span>${i18n.t("advanced")}</span><span>${ADV_KEYS.filter((key) => paramApplies(doc.params.species, key)).length + 5} ${i18n.t("values")}</span></summary>${rows(ADV_KEYS)}</details>
    `;
    panel.querySelectorAll("[data-param]").forEach((el) => {
      el.addEventListener("change", onParam);
      if (el instanceof HTMLInputElement && el.type === "number") {
        el.addEventListener("pointerdown", (ev) => beginScrub(ev, el));
      }
    });
    panel.querySelectorAll<HTMLInputElement>("[data-slide]").forEach((slider) => {
      const key = slider.dataset.slide as NumKey;
      const number = panel.querySelector(`[data-param="${key}"]`) as HTMLInputElement;
      slider.addEventListener("input", () => (number.value = formatValue(key, Number(slider.value))));
      slider.addEventListener("change", () => setParam(key, Number(slider.value), true));
      number.addEventListener("change", () => (slider.value = String(doc.params[key])));
    });
    syncTitle();
    $("#paramSearch").addEventListener("input", () => {
      const q = ($("#paramSearch") as HTMLInputElement).value.trim().toLowerCase();
      if (compact && q) panel.querySelectorAll("details").forEach((group) => (group.open = true));
      panel.querySelectorAll(".row").forEach((row) => {
        const key = (row as HTMLElement).dataset.key ?? "";
        const label = i18n.t(key).toLowerCase();
        (row as HTMLElement).style.display = !q || key.includes(q) || label.includes(q) ? "" : "none";
      });
    });
  }

  let scrub: { key: NumKey; startX: number; startVal: number } | null = null;
  function beginScrub(ev: PointerEvent, input: HTMLInputElement): void {
    // Fingers scroll the panel and use the sliders instead.
    if (ev.pointerType === "touch") return;
    const key = input.dataset.param as NumKey;
    scrub = { key, startX: ev.clientX, startVal: doc.params[key] };
    input.setPointerCapture(ev.pointerId);
  }
  window.addEventListener("pointermove", (ev) => {
    if (!scrub) return;
    const lim = PARAM_LIMITS[scrub.key];
    const delta = (ev.clientX - scrub.startX) * lim.step * 2;
    setParam(scrub.key, scrub.startVal + delta, false);
    const input = root.querySelector(`[data-param="${scrub.key}"]`) as HTMLInputElement | null;
    if (input) input.value = formatValue(scrub.key, doc.params[scrub.key]);
  });
  window.addEventListener("pointerup", () => {
    if (!scrub) return;
    scrub = null;
    requestGrow(true);
  });

  let growTimer = 0;
  function onParam(ev: Event): void {
    const el = ev.target as HTMLInputElement | HTMLSelectElement;
    const key = el.dataset.param!;
    if (key === "species") {
      doc.params = applySpecies(doc.params, el.value as SpeciesId);
      doc.name = `${doc.params.species}${CANOPY_EXT}`;
      rebuildDetails();
      renderChrome();
      weather.greet(isSakura(doc.params.species));
      requestGrow(true);
      return;
    }
    if (key === "leafForm") {
      doc.params.leafForm = el.value as LeafForm;
      requestGrow(true);
      return;
    }
    setParam(key as NumKey, Number(el.value), true);
  }

  function setParam(key: NumKey, value: number, growNow: boolean): void {
    doc.params[key] = clampParam(key, value) as never;
    syncTitle();
    if (growNow) {
      window.clearTimeout(growTimer);
      growTimer = window.setTimeout(() => requestGrow(true), 80);
    }
  }

  function saveDoc(): void {
    downloadText(doc.name.endsWith(CANOPY_EXT) ? doc.name : `${doc.params.species}${CANOPY_EXT}`, serializeDocument(doc));
    log(i18n.t("saved"));
  }

  async function doExport(): Promise<void> {
    if (!result) return;
    const buf = await exportGlb(result);
    downloadBuffer(`${doc.params.species}.glb`, buf, "model/gltf-binary");
    log(i18n.t("exported"));
  }

  async function doExportAnimated(): Promise<void> {
    if (!result) return;
    const tree = result;
    // The export holds up the page for a moment, so the message has to be on screen first.
    showLoading(0.5);
    $("#loadingText").textContent = i18n.t("exporting");
    await new Promise((done) => window.setTimeout(done, 60));
    try {
      const { exportTreeGlb, SEASONS } = await import("../glb");
      const buf = await exportTreeGlb(tree, { quality: compact ? "low" : "medium", growth: true, year: viewport.yearTime, variants: SEASONS });
      downloadBuffer(`${tree.params.species}-animated.glb`, buf, "model/gltf-binary");
      log(i18n.t("exportedAnimated"));
    } catch (error) {
      console.error(error);
      log(i18n.t("exportFailed"));
    } finally {
      showLoading(null);
    }
  }

  $("#fileOpen").addEventListener("change", async (ev) => {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const parsed = parseDocument(await file.text());
      doc = parsed;
      viewport.setEnvironment(doc.view.environment);
      rebuildDetails();
      renderChrome();
      requestGrow(true);
      log(`${i18n.t("loaded")} ${file.name}`);
    } catch {
      log(i18n.t("invalid"));
    }
    (ev.target as HTMLInputElement).value = "";
  });

  $("#playBtn").addEventListener("click", () => {
    windPlaying = !windPlaying;
    syncPlay();
  });
  $("#loopBtn").addEventListener("click", () => {
    doc.wind.loop = !doc.wind.loop;
    $("#loopBtn").classList.toggle("active", doc.wind.loop);
  });
  $("#addGust").addEventListener("click", () => {
    const g: WindKeyframe = { id: nextGustId(doc.wind), time: windTime, peak: 16, length: 1.8 };
    doc.wind.gusts.push(g);
    selectedGust = g.id;
  });
  $("#delGust").addEventListener("click", () => {
    if (!selectedGust) return;
    doc.wind.gusts = doc.wind.gusts.filter((g) => g.id !== selectedGust);
    selectedGust = null;
  });

  const canvas = $("#windCanvas") as HTMLCanvasElement;
  function canvasPos(ev: PointerEvent): { x: number; y: number; t: number; speed: number } {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    const t = (x / r.width) * doc.wind.duration;
    let maxSpeed = 22;
    for (const g of doc.wind.gusts) maxSpeed = Math.max(maxSpeed, g.peak * 1.2);
    maxSpeed = Math.min(80, Math.max(22, maxSpeed));
    const speed = (1 - y / r.height) * maxSpeed;
    return { x, y, t, speed };
  }

  /** A drag on the compact timeline. The scale is held so the curve does not run away from the finger. */
  let touch: null | { hit: WindHit | null; plot: WindPlot; start: WindKeyframe | null; from: [number, number] } = null;
  function plot(): WindPlot {
    return { width: canvas.clientWidth, height: canvas.clientHeight, scale: touch?.plot.scale ?? touchScale(doc.wind) };
  }
  function scrubTo(x: number): void {
    windTime = Math.max(0, Math.min(doc.wind.duration, (x / canvas.clientWidth) * doc.wind.duration));
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (compact) {
      if (touch) return;
      const { x, y } = canvasPos(ev);
      const hit = hitGust(doc.wind, plot(), selectedGust, x, y);
      touch = { hit, plot: plot(), start: hit && { ...hit.gust }, from: [x, y] };
      selectedGust = hit?.gust.id ?? null;
      if (!hit) {
        windPlaying = false;
        syncPlay();
        scrubTo(x);
      }
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
    const p = canvasPos(ev);
    let hit: WindKeyframe | null = null;
    let best = 0.28;
    for (const g of doc.wind.gusts) {
      const d = Math.abs(g.time - p.t);
      if (d < best) {
        best = d;
        hit = g;
      }
    }
    if (hit && Math.abs(hit.peak - p.speed) < 18) {
      selectedGust = hit.id;
      drag = { kind: "gust", id: hit.id, ox: p.x, oy: p.y };
    } else {
      selectedGust = hit?.id ?? null;
      drag = { kind: "scrub", ox: p.x, oy: p.y };
      windTime = Math.max(0, Math.min(doc.wind.duration, p.t));
      windPlaying = false;
      syncPlay();
    }
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (touch && canvas.hasPointerCapture(ev.pointerId)) {
      const { x, y } = canvasPos(ev);
      if (touch.hit) dragGust(doc.wind, touch.plot, touch.hit, touch.start!, touch.from, [x, y]);
      else scrubTo(x);
      return;
    }
    if (!drag) return;
    const p = canvasPos(ev);
    if (drag.kind === "scrub") {
      windTime = Math.max(0, Math.min(doc.wind.duration, p.t));
    } else if (drag.id) {
      const g = doc.wind.gusts.find((x) => x.id === drag!.id);
      if (!g) return;
      g.time = Math.max(0.1, Math.min(doc.wind.duration - 0.1, p.t));
      g.peak = Math.max(1, Math.min(72, p.speed));
    }
  });
  for (const end of ["pointerup", "pointercancel"] as const) {
    canvas.addEventListener(end, (ev) => {
      drag = null;
      if (canvas.hasPointerCapture(ev.pointerId)) touch = null;
    });
  }
  canvas.addEventListener("wheel", (ev) => {
    if (!selectedGust) return;
    ev.preventDefault();
    const g = doc.wind.gusts.find((x) => x.id === selectedGust);
    if (!g) return;
    g.length = Math.max(0.4, Math.min(6, g.length + (ev.deltaY > 0 ? -0.1 : 0.1)));
  }, { passive: false });

  function drawTimeline(): void {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#121417";
    ctx.fillRect(0, 0, w, h);
    let maxSpeed = 22;
    for (const g of doc.wind.gusts) maxSpeed = Math.max(maxSpeed, g.peak * 1.2, windSpeedAt(doc.wind, g.time) * 1.05);
    maxSpeed = Math.min(80, Math.max(22, maxSpeed));
    if (compact) maxSpeed = plot().scale;
    const xOf = (t: number) => (t / doc.wind.duration) * w;
    const yOf = (s: number) => h - (s / maxSpeed) * (h - 8) - 4;

    const selected = doc.wind.gusts.find((g) => g.id === selectedGust);
    if (selected) {
      ctx.fillStyle = "rgba(216,162,74,0.18)";
      ctx.fillRect(xOf(selected.time - selected.length / 2), 0, xOf(selected.length), h);
      if (compact) {
        ctx.fillStyle = "#d8a24a";
        for (const side of [-0.5, 0.5]) {
          ctx.beginPath();
          ctx.roundRect(xOf(selected.time + selected.length * side) - 2.5, h / 2 - 12, 5, 24, 2.5);
          ctx.fill();
        }
      }
    }

    const curve = sampleWindCurve(doc.wind, Math.max(64, Math.floor(w)));
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < curve.length; i++) {
      const t = (i / (curve.length - 1)) * doc.wind.duration;
      ctx.lineTo(xOf(t), yOf(curve[i]));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = "rgba(70,130,190,0.45)";
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < curve.length; i++) {
      const t = (i / (curve.length - 1)) * doc.wind.duration;
      const x = xOf(t);
      const y = yOf(curve[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#7eb6e8";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#8b919a";
    ctx.font = "10px sans-serif";
    for (let t = 0; t <= doc.wind.duration; t += 0.5) {
      const x = xOf(t);
      ctx.fillRect(x, h - 8, 1, 8);
      if (t % 1 === 0) ctx.fillText(String(t), x + 2, 12);
    }

    for (const g of doc.wind.gusts) {
      const x = xOf(g.time);
      const y = yOf(windSpeedAt(doc.wind, g.time));
      ctx.strokeStyle = g.id === selectedGust ? "#e0a24a" : "#d0d4da";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillStyle = g.id === selectedGust ? "#e0a24a" : "#f2f2f2";
      ctx.beginPath();
      ctx.arc(x, y, compact ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = xOf(windTime);
    ctx.strokeStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();

    const speed = windSpeedAt(doc.wind, windTime);
    $("#windReadout").textContent = `${speed.toFixed(1)} m/s  ${windTime.toFixed(1)} / ${doc.wind.duration.toFixed(1)} s`;
    if (selected) {
      $("#gustReadout").textContent = compact
        ? `${i18n.t("peak")} ${selected.peak.toFixed(1)} · ${i18n.t("length")} ${selected.length.toFixed(1)} s`
        : `${i18n.t("peak")} ${selected.peak.toFixed(2)} m/s   ${i18n.t("length")} ${selected.length.toFixed(1)} s`;
    } else {
      $("#gustReadout").textContent = "";
    }
    ($("#delGust") as HTMLButtonElement).disabled = compact && !selected;
  }

  function resize(): void {
    viewport.resize(viewportEl.clientWidth, viewportEl.clientHeight);
  }
  // Applied between frames, because resizing clears the canvas.
  let resized = false;
  new ResizeObserver(() => (resized = true)).observe(viewportEl);
  narrow.addEventListener("change", () => {
    const next = device.touch || narrow.matches;
    if (next === compact) return;
    compact = next;
    applyLayout();
    renderChrome();
    rebuildDetails();
    refreshStats();
  });
  $("#sheetClose").addEventListener("click", () => openSheet(false));
  // Pull the sheet's header down, or the drawer's to the right, to put it away.
  const header = root.querySelector(".tabs") as HTMLElement;
  let pull: [number, number] | null = null;
  header.addEventListener("pointerdown", (ev) => (pull = [ev.clientX, ev.clientY]));
  header.addEventListener("pointermove", (ev) => {
    if (!compact || !pull || Math.max(ev.clientX - pull[0], ev.clientY - pull[1]) < 48) return;
    pull = null;
    openSheet(false);
  });
  if (device.touch) {
    // iOS Safari ignores user-scalable=no, and can leave the page shifted after the keyboard closes.
    document.addEventListener("gesturestart", (ev) => ev.preventDefault());
    document.addEventListener("focusout", () => window.scrollTo(0, 0));
  }
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "f" || ev.key === "F") viewport.frameTree();
    if (ev.key === " ") {
      ev.preventDefault();
      windPlaying = !windPlaying;
      syncPlay();
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && selectedGust && !(ev.target instanceof HTMLInputElement)) {
      doc.wind.gusts = doc.wind.gusts.filter((g) => g.id !== selectedGust);
      selectedGust = null;
    }
  });
  window.addEventListener("click", (ev) => {
    if (!(ev.target as HTMLElement).closest(".menu")) closeMenus();
  });

  applyLayout();
  renderChrome();
  rebuildDetails();
  viewport.setRuler(rulerOn);
  viewport.setEnvironment(doc.view.environment);
  const boot = new URLSearchParams(location.search);
  if (boot.get("view") === "skeleton") setLeafy(false);
  const trees = ForestMode.asked(boot);
  if (trees === null) requestGrow(!boot.has("instant"));
  else forest.open(trees);
  if (boot.has("season")) viewport.setSeason(Number(boot.get("season")));
  if (boot.get("fall") === "autumn") {
    autumnOn = true;
    viewport.setLeafFall(true, "autumn");
    viewport.setSeason(Number(boot.get("season") ?? 0.85));
    if (boot.has("settle")) viewport.settleSeason();
  }
  weather.boot(boot);
  const askedDir = Number(boot.get("windDir"));
  if (boot.has("windDir") && Number.isFinite(askedDir)) windDir.setHeading(askedDir);
  else windDir.setHeading(DEFAULT_HEADING, false);
  if (!boot.has("season") && !boot.has("fall")) weather.greet(isSakura(doc.params.species));
  if (boot.has("touch")) setTouch(true);
  if (boot.get("panel") === "weather") {
    showTab("weather");
    openSheet(compact);
  }
  log(`${i18n.t("app")} ready`);

  const capture = boot.has("capture");
  const fixedDtParam = Number(boot.get("fixedDt"));
  const fixedDt = Number.isFinite(fixedDtParam) && fixedDtParam > 0
    ? Math.min(0.1, fixedDtParam)
    : capture
      ? 1 / 24
      : 0;
  let last = performance.now();
  /** Smoothed seconds per frame, and time since the forest's numbers were last shown. */
  let frameTime = 0;
  let statsAge = 0;
  let simTime = 0;
  const stepFrame = (dt: number, time: number) => {
    if (playingGrowth && result) {
      growthYear = viewport.growthYear;
      $("#statusLeft").textContent = `${i18n.t("yearN", { n: Math.max(1, Math.round(growthYear)) })}   ${result.age} ${i18n.t("years")}`;
      refreshStats();
      if (!viewport.growing && growthYear >= result.age - 0.01) finishGrowth();
    }
    if (windPlaying) {
      windTime += dt;
      if (windTime > doc.wind.duration) windTime = doc.wind.loop ? windTime % doc.wind.duration : doc.wind.duration;
      if (!doc.wind.loop && windTime >= doc.wind.duration) windPlaying = false;
    }
    const windParam = new URLSearchParams(location.search).get("wind");
    const forcedWind = windParam == null ? Number.NaN : Number(windParam);
    const speed = windOn ? (Number.isFinite(forcedWind) ? Math.max(0, forcedWind) : windSpeedAt(doc.wind, windTime)) : 0;
    weather.update();
    viewport.update(dt, time, playingGrowth ? 0 : speed, windTime);
    drawTimeline();
    if (Number.isFinite(forcedWind)) $("#windReadout").textContent = `${speed.toFixed(1)} m/s  ${windTime.toFixed(1)} / ${doc.wind.duration.toFixed(1)} s`;
  };
  const loop = (now: number) => {
    if (resized) {
      resized = false;
      resize();
      if (compact) viewport.reframe();
    }
    const dt = fixedDt > 0 ? fixedDt : Math.min(0.25, Math.max(0, now - last) / 1000);
    if (forest.count !== null) {
      const real = (now - last) / 1000;
      if (real > 0 && real < 1) frameTime = frameTime === 0 ? real : frameTime + (real - frameTime) * 0.08;
      statsAge += real;
      if (statsAge > 0.3) {
        statsAge = 0;
        refreshStats();
      }
    }
    last = now;
    simTime += dt;
    stepFrame(dt, fixedDt > 0 ? simTime : now / 1000);
    requestAnimationFrame(loop);
  };
  resize();
  if (capture) {
    const captureApi = {
      ready: () => Boolean(result) || viewport.forestStats !== null,
      growing: () => playingGrowth,
      year: () => growthYear,
      age: () => result?.age ?? 0,
      falling: () => viewport.getStats().falling,
      step: (frames = 1) => {
        const dt = fixedDt > 0 ? fixedDt : 1 / 24;
        for (let i = 0; i < frames; i++) {
          simTime += dt;
          stepFrame(dt, simTime);
        }
      },
    };
    (window as unknown as { __canopyCapture: typeof captureApi }).__canopyCapture = captureApi;
    stepFrame(fixedDt > 0 ? fixedDt : 1 / 24, 0);
  } else {
    requestAnimationFrame(loop);
  }
}
