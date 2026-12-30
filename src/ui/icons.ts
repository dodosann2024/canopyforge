/** Line icons for the touch toolbar. Text glyphs turn into emoji on some phones. */
const PATHS: Record<string, string> = {
  skeleton: "M12 21V9M12 15l-6-5M12 12l6-5M12 9V3M6 10V6M18 7V3",
  studio: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
  wind: "M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2",
  autumn: "M5 19C5 9 10 4 20 4c0 10-5 15-15 15zM5 19 14 10",
  regrow: "M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5",
  frame: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  grid: "M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16",
  ruler: "M12 3v18M8 3h8M8 21h8M10 9h4M10 15h4",
  menu: "M4 7h16M4 12h16M4 17h16",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  close: "M6 6l12 12M18 6 6 18",
};

export function svgIcon(id: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[id]}"/></svg>`;
}
