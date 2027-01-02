import { growTree } from "/src/core/grow.ts";
import { defaultParams } from "/src/core/params.ts";
import { defaultWindClip, windSpeedAt } from "/src/core/windclip.ts";
import { seasonTemperature, seasonWeather } from "/src/core/season.ts";
import { forestTrees } from "/src/core/forest.ts";
import { demoForest, Viewport } from "/src/render/viewport.ts";

// Driven frame by frame from scripts/capture.mjs. There is no animation loop here,
// so the time a frame takes to draw never changes what is on it.
let view = null;
let result = null;
/** Trees of the last forest shot, by what they were grown for. */
let grove = { key: "", results: [] };
let clip = defaultWindClip();
let time = 0;

/** A number, or [[seconds, value], ...] joined by straight lines. */
function track(keys, t) {
  if (!Array.isArray(keys)) return keys;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1] ?? keys[i];
  return a + (b - a) * Math.min(1, Math.max(0, (t - t0) / Math.max(1e-3, t1 - t0)));
}

/** `path`: [[seconds, [camera], [target]], ...], flown smoothly from stop to stop. */
function fly(path, t) {
  let i = 0;
  while (i < path.length - 2 && t > path[i + 1][0]) i++;
  const [t0, from, look] = path[i];
  const [t1, to, next] = path[i + 1] ?? path[i];
  let k = Math.min(1, Math.max(0, (t - t0) / Math.max(1e-3, t1 - t0)));
  k *= k * (3 - 2 * k);
  const mix = (a, b) => a.map((v, n) => v + (b[n] - v) * k);
  view.camera.position.set(...mix(from, to));
  view.controls.target.set(...mix(look, next));
}

/** `ball`: [[seconds, [x, y, z]], ...], a ball that is pushed through the tree in straight lines. */
function roll({ ball, ballSize = 0.4 }, t) {
  const at = [0, 1, 2].map((axis) => track(ball.map(([when, place]) => [when, place[axis]]), t));
  view.ball.place(...at, ballSize);
}

/** Season and weather of a shot: `year`, `rain`, `snow` and `temperature` are numbers or tracks. */
function conditions(shot, t) {
  if (shot.seasonal && shot.year !== undefined) view.setWeather({ ...seasonWeather(track(shot.year, t)), temperature: seasonTemperature(track(shot.year, t)), pace: shot.pace ?? 1 });
  else if (shot.rain !== undefined || shot.snow !== undefined) {
    view.setWeather({ rain: track(shot.rain ?? 0, t), snow: track(shot.snow ?? 0, t), temperature: track(shot.temperature ?? 2, t), pace: shot.pace ?? 1 });
  }
  if (shot.year !== undefined) view.setYear(track(shot.year, t) % 1);
}

function speedAt(wind, t) {
  if (typeof wind === "number") return wind;
  if (Array.isArray(wind)) {
    // [[seconds, m/s], ...] joined smoothly, with the clip's own turbulence on top.
    let i = 0;
    while (i < wind.length - 2 && t > wind[i + 1][0]) i++;
    const [t0, a] = wind[i];
    const [t1, b] = wind[i + 1] ?? wind[i];
    const k = Math.min(1, Math.max(0, (t - t0) / Math.max(1e-3, t1 - t0)));
    const mean = a + (b - a) * k * k * (3 - 2 * k);
    return Math.max(0, mean * (1 + 0.16 * Math.sin(t * 1.9) + 0.1 * Math.sin(t * 4.3 + 1)));
  }
  return windSpeedAt(clip, t);
}

const api = {
  view: () => view,
  async setup(shot) {
    const stage = document.getElementById("stage");
    stage.style.width = `${shot.width}px`;
    stage.style.height = `${shot.height}px`;
    if (!view) view = new Viewport(stage);
    view.setQuality(shot.quality ?? "high");
    view.setEnvironment(shot.env ?? "studio");
    view.setGrid(shot.grid ?? true);
    view.setMotionBlur(shot.blur ?? true);
    view.frame.samples = shot.samples ?? 4;
    view.camera.fov = shot.fov ?? 32;
    view.resize(shot.width, shot.height);
    const params = { ...defaultParams(shot.species ?? "sycamore"), ...shot.params };
    view.leaveForest();
    if (!result || JSON.stringify(result.params) !== JSON.stringify(params)) result = growTree(params);
    view.clearTree();
    view.setResult(result, shot.view !== "skeleton");
    if (shot.yaw !== undefined) view.tree.object.rotation.y = shot.yaw;
    view.setRuler(shot.ruler ?? false);
    view.setWindDirection(shot.windDir ?? [-1, 0, 0.18]);
    if (shot.autumn !== undefined) {
      view.setLeafFall(true, "autumn");
      view.setSeason(shot.autumn);
      if (shot.settle) view.settleSeason();
    }
    if (shot.leafFall === false) view.setLeafFall(false, "occasional");
    if (shot.growFrom !== undefined) view.showGrowth(result, shot.growFrom);
    view.setWeather({ rain: 0, snow: 0 });
    view.resetWeather();
    view.setYear(null);
    conditions(shot, 0);
    if (shot.weather) view.resetWeather(shot.weather);
    if (shot.forest) {
      const plan = demoForest(shot.forest, shot.mix ?? [{ species: params.species, weight: 5 }, { species: "birch", weight: 2 }, { species: "pine", weight: 1 }]);
      const trees = forestTrees(plan, shot.quality ?? "high");
      const key = JSON.stringify(trees);
      if (grove.key !== key) grove = { key, results: trees.map((tree) => growTree(tree.params)) };
      view.showForest(plan, grove.results);
    }
    view.setTouch(Boolean(shot.ball));
    if (shot.ball) roll(shot, 0);
    view.frameTree();
    if (shot.camera) {
      view.camera.position.set(...shot.camera);
      view.controls.target.set(...(shot.target ?? [0, 8, 0]));
      view.controls.minDistance = 0;
      view.controls.update();
    }
    if (shot.zoom) view.camera.position.sub(view.controls.target).divideScalar(shot.zoom).add(view.controls.target);
    view.controls.enableDamping = false;
    await view.ready();
    time = 0;
    const s = view.getStats();
    return { ...s, height: result.height, growMs: result.growMs, camera: view.camera.position.toArray(), target: view.controls.target.toArray() };
  },
  /** Advance the wind without drawing, to reach a settled or gusty state quickly. */
  warm(seconds, wind) {
    for (let t = 0; t < seconds; t += 1 / 30) {
      time += 1 / 30;
      view.simulate(1 / 30, time, speedAt(wind, time));
    }
  },
  rewind() {
    time = 0;
  },
  /** Run a shot up to a moment without drawing it. */
  skipTo(seconds, dt, shot) {
    while (time < seconds - dt / 2) this.frame(dt, shot, false);
  },
  /** Step one frame. Workers that share a video step every frame and draw only their own. */
  frame(dt, shot, draw = true) {
    time += dt;
    conditions(shot, time);
    if (shot.growPerSecond) view.showGrowth(result, Math.min(result.age, (shot.growFrom ?? 0) + time * shot.growPerSecond));
    if (shot.orbit) {
      const c = view.camera.position.clone().sub(view.controls.target).applyAxisAngle(view.camera.up, shot.orbit * dt);
      view.camera.position.copy(view.controls.target).add(c);
    }
    if (shot.path) fly(shot.path, time);
    if (shot.ball) roll(shot, time);
    if (!draw) {
      view.simulate(dt, time, speedAt(shot.wind ?? 0, time));
      view.frame.skip(view.camera);
      return null;
    }
    view.update(dt, time, speedAt(shot.wind ?? 0, time));
    return view.canvas.toDataURL("image/jpeg", 0.95);
  },
};
window.capture = api;
