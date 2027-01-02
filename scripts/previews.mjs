/**
 * Rebuild everything in docs/preview, except godot.jpg, which is a picture from Godot.
 *
 *   npm i --no-save playwright-core
 *   node scripts/previews.mjs [work dir]
 *
 * Draws the shots in capture/previews.json with capture.mjs, turns them into the
 * hero, stills and animated WebPs (a third the size of GIFs), and photographs the demo.
 * Shots already in the work dir are kept, so delete a file to draw it again.
 * Takes the same environment variables as capture.mjs.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "..");
const work = resolve(process.argv[2] ?? join(tmpdir(), "canopyforge-previews"));
const out = join(root, "docs/preview");
mkdirSync(work, { recursive: true });
mkdirSync(out, { recursive: true });

const ffmpeg = (...args) => execFileSync(process.env.FFMPEG ?? "ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const shots = JSON.parse(readFileSync(join(root, "scripts/capture/previews.json"), "utf8"));
const drawn = (shot) => join(work, `${shot.name}.${shot.seconds ? "mp4" : "jpg"}`);

const missing = shots.filter((shot) => !existsSync(drawn(shot)));
if (missing.length > 0) {
  writeFileSync(join(work, "shots.json"), JSON.stringify(missing));
  execFileSync(process.execPath, [join(root, "scripts/capture.mjs"), join(work, "shots.json"), work], { stdio: "inherit" });
}

// One tree in four seasons: a strip of each, left to right.
const strips = [["spring", 215, 415], ["summer", 630, 235], ["autumn", 865, 235], ["winter", 1100, 415]];
ffmpeg(
  ...strips.flatMap(([season]) => ["-i", join(work, `hero-${season}.jpg`)]),
  "-filter_complex", `${strips.map(([, x, w], i) => `[${i}]crop=${w}:860:${x}:20[s${i}]`).join(";")};[s0][s1][s2][s3]hstack=4`,
  "-q:v", "3", join(out, "hero.jpg"),
);

for (const shot of shots.filter(({ name }) => !/^(hero|species)-/.test(name))) {
  // libwebp stores every frame whole. libwebp_anim is no smaller and leaves stale blocks in the sky.
  if (!shot.seconds) ffmpeg("-i", drawn(shot), "-vf", "scale=900:-1:flags=lanczos", "-q:v", "4", join(out, `${shot.name}.jpg`));
  else ffmpeg("-i", drawn(shot), "-vf", "scale=480:-1:flags=lanczos", "-c:v", "libwebp", "-q:v", "45", "-compression_level", "6", "-loop", "0", join(out, `${shot.name}.webp`));
}

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const server = await createServer({ root, server: { port: 0, host: "127.0.0.1", hmr: false }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/usr/local/bin/google-chrome",
  args: (process.env.GL_FLAGS ?? "--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist").split(" "),
});
// All species on one sheet, each under the name that the API uses.
const sheet = await browser.newPage({ viewport: { width: 1824, height: 1832 } });
const tiles = shots.filter(({ name }) => name.startsWith("species-")).map(({ name }) => {
  const image = readFileSync(join(work, `${name}.jpg`)).toString("base64");
  return `<figure style="background-image:url(data:image/jpeg;base64,${image})"><figcaption>${name.slice(8)}</figcaption></figure>`;
});
await sheet.setContent(`<style>
  body { margin: 0; background: #f6f7f4; }
  div { display: grid; gap: 8px; margin-bottom: 8px; grid: 500px 500px / repeat(4, 1fr); }
  div + div { grid: 408px / repeat(5, 1fr); }
  div + div + div { grid: 400px / repeat(3, 1fr); }
  figure { margin: 0; position: relative; background-size: cover; background-position: center; }
  figcaption { position: absolute; left: 12px; bottom: 12px; padding: 4px 11px; border-radius: 8px; background: #18201c; color: #fff; font: 19px monospace; }
</style><div>${tiles.slice(0, 8).join("")}</div><div>${tiles.slice(8, 13).join("")}</div><div>${tiles.slice(13).join("")}</div>`, { waitUntil: "load" });
await sheet.screenshot({ path: join(out, "species.jpg"), type: "jpeg", quality: 86 });
await sheet.close();

/** Open the demo, switch it to English and wait until the tree stands. */
async function openDemo(options, query) {
  const page = await browser.newPage({ screen: options.viewport, ...options });
  page.setDefaultTimeout(0);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/${query}`);
  if (options.isMobile) {
    await page.locator(".menubar button").first().click();
    await page.locator(".menu-pop button", { hasText: "English" }).click();
  } else await page.locator("#langBtn").click();
  await page.waitForFunction(() => document.querySelector("#stats").textContent.includes(","));
  return page;
}
/** Let the scene settle for `wait` ms. With the wind timeline in view, also wait for the lull after the last gust. */
const photograph = async (page, name, wait, timeline = true) => {
  await page.waitForTimeout(wait);
  if (timeline) await page.waitForFunction(() => /  (9\.\d|0\.[0-4]) \/ /.test(document.querySelector("#windReadout").textContent));
  const png = join(work, `${name}.png`);
  await page.screenshot({ path: png });
  // The desktop status bar keeps the message logged before the language switch, so leave it out.
  ffmpeg("-i", png, "-vf", name === "editor" ? "crop=iw:ih-24:0:0" : "null", "-q:v", "3", join(out, `${name}.jpg`));
};

const phone = await openDemo({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, "?instant");
await photograph(phone, "phone", 6000);
await phone.locator("#weatherBtn").click();
await phone.locator('[data-season="autumnSeason"]').click();
await photograph(phone, "phone-weather", 12000, false);

const desktop = await openDemo({ viewport: { width: 1280, height: 760 } }, "?instant&panel=weather");
await desktop.locator('[data-season="autumnSeason"]').click();
await photograph(desktop, "editor", 25000);

await browser.close();
await server.close();
