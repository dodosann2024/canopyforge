// Writes the API reference from the types and comments in src. Run by `npm run dev` and `npm run build` in here.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const ENTRIES = { canopyforge: "src/index.ts", "canopyforge/core": "src/core/index.ts", "canopyforge/r3f": "src/r3f/index.ts", "canopyforge/glb": "src/glb/index.ts" };

/** What goes on which page, in this order. The test fails if an export is missing. */
export const PAGES = {
  tree: {
    title: ["Tree", "树 Tree"],
    lead: ["One tree: create it, add `tree.object` to your scene, and call `tree.update(dt)` once per frame.", "单棵树：创建后把 `tree.object` 加入场景，每帧调用一次 `tree.update(dt)`。"],
    names: ["createTree", "TreeOptions", "TreeRenderOptions", "Tree", "WindControl", "TreeStats", "BarkTextures", "loadBarkTextures", "makeLeafTexture", "makeGroundTexture", "makeHumanTexture", "VelocityUniforms"],
  },
  forest: {
    title: ["Forest", "森林 Forest"],
    lead: ["Many trees at once. A few are grown, and each is drawn many times.", "大量树木：只生成少数几棵，再把每棵重复绘制多次。"],
    names: ["createForest", "ForestOptions", "ForestPlan", "ScatterOptions", "ForestArea", "ForestSpecies", "ForestPlacement", "Forest", "ForestStats", "forestTrees", "ForestTree", "scatterForest", "ForestLayout", "FOREST_BUDGET", "ForestBudget"],
  },
  weather: {
    title: ["Weather", "天气 Weather"],
    lead: ["Rain, puddles and snow for a scene with trees.", "为含有树木的场景添加雨、水洼和雪。"],
    names: ["createWeather", "WeatherSceneOptions", "WeatherOptions", "Weather", "WeatherState", "WeatherLight", "WeatherSubject", "Shelter", "WeatherModel", "CALM_WEATHER", "seasonWeather", "seasonTemperature", "yearDate"],
  },
  interaction: {
    title: ["Wind and contact", "风与接触"],
    lead: ["One wind for a whole scene, and bodies that push leaves and branches aside. Both work with `Tree` and `Forest`.", "供整个场景共用的风场，以及拨开枝叶的物体。两者都适用于 `Tree` 和 `Forest`。"],
    names: ["createWind", "WindOptions", "Wind", "GustOptions", "WindSample", "windShader", "WindShader", "Collider", "SphereCollider", "CapsuleCollider", "Place"],
  },
  export: {
    title: ["Animated GLB", "动画 GLB"],
    lead: ["Writes a tree with bones and animation clips to a `.glb` file. From `canopyforge/glb`.", "把带骨骼和动画片段的树写入 `.glb` 文件。来自 `canopyforge/glb`。"],
    names: ["exportTreeGlb", "TreeGlbOptions", "GlbSway", "SEASONS", "BarkImages"],
  },
  species: {
    title: ["Species, growth and quality", "树种、生长与画质"],
    lead: ["The growth simulation and its parameters. Everything here works without a renderer.", "生长模拟及其参数。这里的所有内容都不需要渲染器。"],
    names: ["growTree", "TreeParams", "SpeciesId", "defaultParams", "applySpecies", "cloneParams", "paramApplies", "clampParam", "PARAM_LIMITS", "GROWTH_KEYS", "SPECIES_IDS", "SPECIES", "SpeciesDef", "SpeciesLook", "SprayLook", "FlowerLook", "LeafForm", "GrowResult", "Skeleton", "Shoots", "Bounds", "sampleGrowth", "GrowthSample", "Quality", "QUALITY_BUDGET", "QualityBudget", "EFFECT_BUDGET", "EffectBudget"],
  },
  simulation: {
    title: ["Simulation parts", "模拟模块"],
    lead: ["The parts that `Tree` and `Forest` are made of, for renderers and tools of your own. Most projects do not need them.", "`Tree` 和 `Forest` 内部使用的模块，供自行编写渲染器或工具时使用。大多数项目用不到。"],
    names: ["WindClip", "WindKeyframe", "defaultWindClip", "cloneWind", "windSpeedAt", "sampleWindCurve", "nextGustId", "buildWindRig", "WindRig", "SwaySolver", "BranchCover", "SnowSlide", "LeafTraits", "LeafStage", "leafTraits", "leafStage", "leafDropTime", "foliageShare", "isEvergreen", "autumnPalette", "leafColour", "foliageColor", "foliageRetention", "detachChance", "LeafFallOptions", "LeafFallState", "FallingLeaf", "createLeafFall", "spawnFallingLeaf", "stepLeafFall", "LeafFlight", "FlightOptions", "LooseLeaf"],
  },
  react: {
    title: ["React Three Fiber", "React Three Fiber"],
    lead: ["Components and hooks from `canopyforge/r3f`. Use them inside `<Canvas>`.", "来自 `canopyforge/r3f` 的组件和 Hook，在 `<Canvas>` 内使用。"],
    entry: "canopyforge/r3f",
    names: ["Tree", "TreeProps", "useTree", "UseTreeOptions", "Forest", "ForestProps", "useForest", "UseForestOptions", "Weather", "WeatherProps", "useWeather", "useWind", "Collider", "ColliderProps", "Ground", "ClimateProps", "PlacementProps", "Refable"],
  },
};

const FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;

/** Every public export with its comment, signature and members. */
export function readApi() {
  const { options } = ts.getParsedCommandLineOfConfigFile(join(root, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} });
  const program = ts.createProgram(Object.values(ENTRIES).map((file) => join(root, file)), options);
  const checker = program.getTypeChecker();
  const text = (symbol) => ts.displayPartsToString(symbol.getDocumentationComment(checker)).replace(/\s*\n\s*/g, " ").trim();
  const params = (symbol) => symbol.getJsDocTags(checker).filter((tag) => tag.name === "param").map((tag) => {
    const [name, ...rest] = ts.displayPartsToString(tag.text).replace(/\s*\n\s*/g, " ").split(" ");
    return { name, doc: rest.join(" ").replace(/^[-–]\s*/, "") };
  });
  const typeOf = (type, node) => checker.typeToString(type, node, FLAGS).replace(/import\("[^"]+"\)\./g, "");
  const hidden = (node) => ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Private;

  /** `(a: number, b?: string): void`, with a readable name for parameters that are taken apart. */
  const call = (node) => {
    const signature = checker.getSignatureFromDeclaration(node);
    const list = node.parameters.map((p) => {
      const name = ts.isIdentifier(p.name) ? p.name.text : "options";
      const optional = p.initializer || p.questionToken ? "?" : "";
      const type = p.type ? p.type.getText().replace(/\s+/g, " ") : typeOf(checker.getTypeAtLocation(p), p);
      return `${p.dotDotDotToken ? "..." : ""}${name}${optional}: ${type}`;
    });
    return `(${list.join(", ")}): ${node.type ? node.type.getText().replace(/\s+/g, " ") : typeOf(signature.getReturnType(), node)}`;
  };

  const member = (node) => {
    const symbol = checker.getSymbolAtLocation(node.name);
    const name = node.name.getText();
    const isCall = ts.isMethodDeclaration(node) || ts.isMethodSignature(node);
    const type = isCall ? call(node) : node.type ? node.type.getText().replace(/\s+/g, " ") : typeOf(checker.getTypeAtLocation(node), node);
    const still = ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static ? "static " : "";
    return { name, signature: `${still}${name}${node.questionToken ? "?" : ""}${isCall ? "" : ": "}${type}`, doc: text(symbol), params: params(symbol) };
  };

  const items = new Map();
  for (const [entry, file] of Object.entries(ENTRIES)) {
    const module = checker.getSymbolAtLocation(program.getSourceFile(join(root, file)));
    for (let symbol of checker.getExportsOfModule(module)) {
      const { name } = symbol;
      if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      const key = entry === "canopyforge/r3f" ? `r3f:${name}` : name;
      if (items.has(key)) {
        items.get(key).entries.push(entry);
        continue;
      }
      const node = symbol.declarations[0];
      const item = { name, entries: [entry], doc: text(symbol), params: params(symbol), members: [], kind: "type", signature: "" };
      if (ts.isFunctionDeclaration(node)) Object.assign(item, { kind: "function", signature: `function ${name}${call(node)}` });
      else if (ts.isTypeAliasDeclaration(node)) item.signature = node.getText().replace(/^export /, "");
      else if (ts.isVariableDeclaration(node)) {
        const component = entry === "canopyforge/r3f";
        item.kind = component ? "component" : "constant";
        item.signature = component ? `<${name} {...props} />  // props: ${name}Props` : `const ${name}: ${node.type ? node.type.getText() : typeOf(checker.getTypeAtLocation(node), node)}`;
      } else {
        const isClass = ts.isClassDeclaration(node);
        const bases = (node.heritageClauses ?? []).map((clause) => clause.getText()).join(" ");
        item.kind = isClass ? "class" : "interface";
        item.signature = `${item.kind} ${name}${bases ? ` ${bases}` : ""}`;
        item.members = node.members.filter((m) => m.name && !hidden(m)).map(member).filter((m) => !/^@internal/.test(m.doc) && !isInternal(node, m.name));
      }
      items.set(key, item);
    }
  }
  return items;
}

const isInternal = (node, name) => ts.isClassDeclaration(node) && node.members.some((m) => m.name?.getText() === name && ts.getJSDocTags(m).some((tag) => tag.tagName.text === "internal"));

export const keyOf = (page, name) => (PAGES[page].entry ? `r3f:${name}` : name);

/** All English texts of the reference. Each needs a translation in `api.zh.json`. */
export function textsOf(items) {
  const out = new Set();
  for (const item of items.values()) for (const part of [item, ...item.members]) for (const { doc } of [part, ...part.params]) if (doc) out.add(doc);
  return [...out];
}

export const readTranslations = () => JSON.parse(readFileSync(join(here, "api.zh.json"), "utf8"));

const WORDS = {
  en: { function: "function", class: "class", interface: "interface", type: "type", constant: "constant", component: "component", member: "Member", what: "What it does", from: "from", generated: "This page is generated from the types in the source code." },
  zh: { function: "函数", class: "类", interface: "接口", type: "类型", constant: "常量", component: "组件", member: "成员", what: "说明", from: "来自", generated: "本页由源代码中的类型生成。" },
};

const cell = (value) => value.replace(/\|/g, "\\|").replace(/</g, "&lt;");
const code = (value) => `<code v-pre>${value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "&#124;").replace(/([*_`[\]])/g, "\\$1")}</code>`;

function render(page, items, lang, translate) {
  const { title, lead, names } = PAGES[page];
  const words = WORDS[lang];
  const at = lang === "zh" ? 1 : 0;
  const out = [`---\noutline: 2\neditLink: false\n---\n\n# ${title[at]}\n\n${lead[at]}\n`];
  const args = (list, glue) => list.filter((p) => p.doc).map((p) => `${code(p.name)}${lang === "zh" ? "：" : ": "}${cell(translate(p.doc))}`).join(glue);
  for (const name of names) {
    const item = items.get(keyOf(page, name));
    if (!item) throw new Error(`The API page "${page}" lists ${name}, which is not exported`);
    out.push(`## ${name} {#${name}}\n`);
    out.push(`<p class="api-kind"><span>${words[item.kind]}</span> ${words.from} ${item.entries.map((e) => `<code>${e}</code>`).join(", ")}</p>\n`);
    out.push(`\`\`\`${item.kind === "component" ? "tsx" : "ts"}\n${item.signature}\n\`\`\`\n`);
    if (item.doc) out.push(`${translate(item.doc).replace(/</g, "&lt;")}\n`);
    const own = args(item.params, "\n- ");
    if (own) out.push(`- ${own}\n`);
    if (item.members.length > 0) {
      out.push(`| ${words.member} | ${words.what} |\n| --- | --- |`);
      for (const m of item.members) {
        const extra = args(m.params, "<br>");
        out.push(`| ${code(m.signature)} | ${cell(translate(m.doc))}${extra ? `<br>${extra}` : ""} |`);
      }
      out.push("");
    }
  }
  out.push(`<p class="api-note">${words.generated}</p>\n`);
  return out.join("\n");
}

export function writeApi() {
  const items = readApi();
  const chinese = readTranslations();
  for (const page of Object.keys(PAGES)) {
    for (const [lang, dir, translate] of [["en", "api", (s) => s], ["zh", "zh/api", (s) => chinese[s] ?? s]]) {
      const file = join(here, dir, `${page}.md`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, render(page, items, lang, translate));
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeApi();
