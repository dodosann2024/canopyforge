/**
 * Deterministic offscreen capture.
 *
 *   npm i --no-save playwright-core
 *   node scripts/capture.mjs shots.json outDir
 *
 * shots.json is a list of shots: { name, width, height, env, view, wind, warm, seconds, fps, camera, target, ... }.
 * `seconds` makes an mp4, otherwise one jpg is written. Frames are stepped with a
 * fixed timestep, so a slow software renderer gives the same video as a fast GPU.
 * `forest` shows that many trees instead of one, and `path` flies the camera, see stage.js.
 * `at` starts that many seconds into the shot, which is how to take a still from the middle of a video.
 * `outWidth` scales a video down after drawing, which smooths edges more cheaply than MSAA in software GL.
 * Work is spread over JOBS browsers (default 4).
 * Set CHROME to a browser binary and FFMPEG to an ffmpeg binary if they are not on the default path.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const [, , shotsFile, outDir = "capture"] = process.argv;
const shots = JSON.parse(readFileSync(shotsFile, "utf8"));
const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
mkdirSync(outDir, { recursive: true });

const server = await createServer({ root: resolve(import.meta.dirname, ".."), server: { port: 0, host: "127.0.0.1", hmr: false }, optimizeDeps: { entries: ["index.html"] }, logLevel: "error" });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/scripts/capture/index.html`;

/** Software GL is mostly single-threaded, so each worker gets its own browser. */
async function openStage() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? "/usr/local/bin/google-chrome",
    args: (process.env.GL_FLAGS ?? "--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist").split(" "),
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(0);
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !/ReadPixels|GPU stall|willReadFrequently|404/.test(m.text()) && console.log(m.text().slice(0, 1500)));
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.capture);
  return { browser, page };
}

const decode = (data) => Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
const jobs = Math.max(1, Number(process.env.JOBS ?? 4));
const stages = [await openStage()];

async function prepare({ page }, shot) {
  const info = await page.evaluate((s) => window.capture.setup(s), shot);
  if (shot.warm) await page.evaluate((s) => window.capture.warm(s.warm, s.warmWind ?? s.wind ?? 0), shot);
  await page.evaluate(() => window.capture.rewind());
  if (shot.at) await page.evaluate((s) => window.capture.skipTo(s.at, 1 / (s.fps ?? 24), s), shot);
  // This step is not drawn; it gives motion blur a previous pose to measure from.
  await page.evaluate((s) => window.capture.frame(1 / (s.fps ?? 24), s, false), shot);
  return info;
}

async function still(stage, shot) {
  const info = await prepare(stage, shot);
  const dt = 1 / (shot.fps ?? 24);
  writeFileSync(join(outDir, `${shot.name}.jpg`), decode(await stage.page.evaluate(([t, s]) => window.capture.frame(t, s), [dt, shot])));
  return info;
}

async function video(shot) {
  while (stages.length < jobs) stages.push(await openStage());
  const fps = shot.fps ?? 24;
  const total = Math.round(shot.seconds * fps);
  const args = `-y -loglevel error -f image2pipe -framerate ${fps} -c:v mjpeg -i - -c:v libx264 -crf ${shot.crf ?? 19}${shot.outWidth ? ` -vf scale=${shot.outWidth}:-2:flags=area` : ""} -pix_fmt yuv420p -movflags +faststart`;
  const ffmpeg = spawn(process.env.FFMPEG ?? "ffmpeg", [...args.split(" "), join(outDir, `${shot.name}.mp4`)], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Map();
  let written = 0;
  let info;
  await Promise.all(
    stages.map(async (stage, k) => {
      info = await prepare(stage, shot);
      for (let i = 0; i < total; i++) {
        const mine = i % stages.length === k;
        const image = await stage.page.evaluate(([dt, s, draw]) => window.capture.frame(dt, s, draw), [1 / fps, shot, mine]);
        if (!mine) continue;
        done.set(i, decode(image));
        while (done.has(written)) {
          ffmpeg.stdin.write(done.get(written));
          done.delete(written++);
          if (written % 24 === 0) console.log(shot.name, `${written}/${total}`);
        }
      }
    }),
  );
  ffmpeg.stdin.end();
  await new Promise((r) => ffmpeg.once("close", r));
  return info;
}

const queue = shots.map((shot) => ({ width: 960, height: 540, ...shot }));
const report = (shot, started, info) => console.log(shot.name, `${((Date.now() - started) / 1000).toFixed(1)}s`, JSON.stringify(info));
const stills = queue.filter((s) => !s.seconds);
while (stages.length < Math.min(jobs, stills.length)) stages.push(await openStage());
await Promise.all(
  stages.map(async (stage) => {
    for (let shot = stills.shift(); shot; shot = stills.shift()) {
      const started = Date.now();
      report(shot, started, await still(stage, shot));
    }
  }),
);
for (const shot of queue.filter((s) => s.seconds)) {
  const started = Date.now();
  report(shot, started, await video(shot));
}
await Promise.all(stages.map(({ browser }) => browser.close()));
await server.close();
