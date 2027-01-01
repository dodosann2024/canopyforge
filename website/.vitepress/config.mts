import { defineConfig, type DefaultTheme } from "vitepress";

const repo = "https://github.com/dodosann2024/canopyforge";
const demo = "https://dodosann2024.github.io/canopyforge/";

const GUIDE = [
  ["getting-started", "Getting started", "快速上手"],
  ["species", "Species and parameters", "树种与参数"],
  ["forests", "Forests", "森林"],
  ["seasons-weather", "Seasons and weather", "季节与天气"],
  ["interaction", "Characters and game wind", "角色互动与游戏风"],
  ["export", "Unity, Godot and Blender", "导出到 Unity、Godot 和 Blender"],
  ["react", "React Three Fiber", "React Three Fiber"],
  ["performance", "Quality and performance", "画质与性能"],
  ["examples", "Examples", "示例"],
];
const API = [
  ["tree", "Tree", "树 Tree"],
  ["forest", "Forest", "森林 Forest"],
  ["weather", "Weather", "天气 Weather"],
  ["interaction", "Wind and contact", "风与接触"],
  ["export", "Animated GLB", "动画 GLB"],
  ["species", "Species, growth, quality", "树种、生长与画质"],
  ["react", "React components", "React 组件"],
  ["simulation", "Simulation parts", "模拟组件"],
];

function theme(chinese: boolean): DefaultTheme.Config {
  const base = chinese ? "/zh" : "";
  const label = ([, en, zh]: string[]) => (chinese ? zh : en);
  return {
    nav: [
      { text: chinese ? "指南" : "Guide", link: `${base}/guide/getting-started`, activeMatch: "/guide/" },
      { text: "API", link: `${base}/api/tree`, activeMatch: "/api/" },
      { text: chinese ? "在线演示" : "Live demo", link: demo },
    ],
    sidebar: [
      { text: chinese ? "指南" : "Guide", items: GUIDE.map((page) => ({ text: label(page), link: `${base}/guide/${page[0]}` })) },
      { text: chinese ? "API 参考" : "API reference", items: API.map((page) => ({ text: label(page), link: `${base}/api/${page[0]}` })) },
    ],
    editLink: { pattern: `${repo}/edit/main/website/:path`, text: chinese ? "在 GitHub 上编辑此页" : "Edit this page on GitHub" },
    ...(chinese && {
      outline: { label: "本页内容" },
      docFooter: { prev: "上一页", next: "下一页" },
      darkModeSwitchLabel: "外观",
      lightModeSwitchTitle: "切换到浅色模式",
      darkModeSwitchTitle: "切换到深色模式",
      sidebarMenuLabel: "菜单",
      returnToTopLabel: "返回顶部",
      langMenuLabel: "切换语言",
    }),
  };
}

const icon =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='%231b1d22'/><path d='M16 28 V16 M16 16 L9 10 M16 16 L23 9 M16 20 L11 17 M16 20 L22 16' stroke='%238fbf6a' stroke-width='1.6' fill='none'/><circle cx='9' cy='9' r='3.2' fill='%236a9a48'/><circle cx='23' cy='8' r='3.4' fill='%237aaa52'/><circle cx='16' cy='7' r='3.6' fill='%238fbf6a'/></svg>";

export default defineConfig({
  title: "CanopyForge",
  base: "/canopyforge/docs/",
  outDir: "../dist/docs", // next to the demo
  lastUpdated: false,
  srcExclude: ["node_modules/**"],
  head: [["link", { rel: "icon", href: icon }]],
  vite: { server: { fs: { allow: [".."] } } },
  themeConfig: {
    logo: { src: icon, alt: "" },
    socialLinks: [
      { icon: "github", link: repo },
      { icon: "npm", link: "https://www.npmjs.com/package/canopyforge" },
    ],
    search: {
      provider: "local",
      options: {
        locales: {
          zh: {
            translations: {
              button: { buttonText: "搜索", buttonAriaLabel: "搜索" },
              modal: {
                displayDetails: "显示详细列表",
                resetButtonTitle: "清除",
                backButtonTitle: "关闭",
                noResultsText: "没有找到结果",
                footer: { selectText: "选择", navigateText: "切换", closeText: "关闭" },
              },
            },
          },
        },
      },
    },
  },
  locales: {
    root: { label: "English", lang: "en", description: "Procedural trees for Three.js and React Three Fiber", themeConfig: theme(false) },
    zh: { label: "简体中文", lang: "zh-CN", description: "面向 Three.js 和 React Three Fiber 的程序化树木", themeConfig: theme(true) },
  },
});
