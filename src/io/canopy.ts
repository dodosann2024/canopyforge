import { cloneParams, defaultParams, isLeafForm, isSpeciesId } from "../core/params";
import { cloneWind, defaultWindClip } from "../core/windclip";
import type { TreeParams, WindClip } from "../core/types";

export const CANOPY_FORMAT = "canopyforge";
export const CANOPY_VERSION = 1;
export const CANOPY_EXT = ".canopy";

export interface CanopyDocument {
  format: typeof CANOPY_FORMAT;
  version: number;
  name: string;
  params: TreeParams;
  wind: WindClip;
  view: {
    environment: "studio" | "outdoor";
    leafy: boolean;
  };
}

export function createDocument(params = defaultParams(), wind = defaultWindClip()): CanopyDocument {
  return {
    format: CANOPY_FORMAT,
    version: CANOPY_VERSION,
    name: `${params.species}${CANOPY_EXT}`,
    params: cloneParams(params),
    wind: cloneWind(wind),
    view: { environment: "outdoor", leafy: true },
  };
}

export function serializeDocument(doc: CanopyDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseDocument(text: string): CanopyDocument {
  const raw = JSON.parse(text) as Partial<CanopyDocument>;
  if (raw.format !== CANOPY_FORMAT) {
    throw new Error("Not a CanopyForge document");
  }
  const base = createDocument();
  const p = { ...base.params, ...(raw.params ?? {}) };
  if (!isSpeciesId(p.species)) p.species = "sycamore";
  if (!isLeafForm(p.leafForm)) p.leafForm = "cards";
  const wind = raw.wind ? cloneWind({ ...base.wind, ...raw.wind, gusts: raw.wind.gusts ?? base.wind.gusts }) : base.wind;
  return {
    format: CANOPY_FORMAT,
    version: CANOPY_VERSION,
    name: typeof raw.name === "string" ? raw.name : base.name,
    params: p,
    wind,
    view: {
      environment: raw.view?.environment === "studio" ? "studio" : "outdoor",
      leafy: raw.view?.leafy !== false,
    },
  };
}

export function downloadText(filename: string, text: string, mime = "application/json"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBuffer(filename: string, data: ArrayBuffer, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
