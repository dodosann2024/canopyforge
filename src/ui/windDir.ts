/** Default demo wind: toward −X, a little toward +Z, so the framed view blows right to left. */
export const DEFAULT_WIND_DIR: [number, number, number] = [-1, 0, 0.18];

/** Heading in degrees, 0 toward +X and 90 toward +Z, wrapped to 0–360. */
export function headingOf(x: number, z: number): number {
  const deg = (Math.atan2(z, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Horizontal unit vector the wind blows toward. */
export function vectorOf(deg: number): [number, number, number] {
  const r = ((((deg % 360) + 360) % 360) * Math.PI) / 180;
  return [Math.cos(r), 0, Math.sin(r)];
}

export const DEFAULT_HEADING = headingOf(DEFAULT_WIND_DIR[0], DEFAULT_WIND_DIR[2]);

export function wrapHeading(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

type Labels = {
  t: (key: string, vars?: Record<string, string | number>) => string;
};

/** Compass, slider and flip buttons for the demo wind heading. */
export class WindDirControl {
  heading = DEFAULT_HEADING;
  private readonly host: HTMLElement;
  private readonly i18n: Labels;
  private readonly onChange: (heading: number) => void;
  private dragging = false;

  constructor(host: HTMLElement, i18n: Labels, onChange: (heading: number) => void) {
    this.host = host;
    this.i18n = i18n;
    this.onChange = onChange;
    host.addEventListener("pointerdown", (ev) => this.onPointer(ev));
    host.addEventListener("click", (ev) => this.onClick(ev));
    host.addEventListener("input", (ev) => this.onInput(ev));
    host.addEventListener("keydown", (ev) => this.onKey(ev));
    window.addEventListener("pointermove", (ev) => this.onDrag(ev));
    window.addEventListener("pointerup", () => (this.dragging = false));
    window.addEventListener("pointercancel", () => (this.dragging = false));
    this.render();
  }

  setHeading(deg: number, emit = true): void {
    this.heading = wrapHeading(deg);
    this.paint();
    if (emit) this.onChange(this.heading);
  }

  render(): void {
    const t = (key: string): string => this.i18n.t(key);
    this.host.innerHTML = `
      <button type="button" class="wind-dial" id="windDial" aria-label="${t("windDirDial")}">
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="21" />
          <path class="wind-tick" d="M24 5.5v3.2M24 39.3v3.2M5.5 24h3.2M39.3 24h3.2" />
          <g class="wind-arrow" id="windArrow">
            <path d="M11 24h20" />
            <path d="M26.5 18.5 34 24l-7.5 5.5" />
          </g>
        </svg>
      </button>
      <div class="wind-dir-meta">
        <div class="wind-dir-read">
          <span class="wind-dir-name" id="windDirLbl">${t("windDir")}</span>
          <output id="windDirOut"></output>
        </div>
        <input type="range" id="windDirSlider" min="0" max="360" step="1" aria-label="${t("windDir")}" />
      </div>
      <div class="wind-dir-flips">
        <button type="button" id="windLeft" title="${t("windLeft")}" aria-label="${t("windLeft")}">←</button>
        <button type="button" id="windRight" title="${t("windRight")}" aria-label="${t("windRight")}">→</button>
        <button type="button" id="windFlip" title="${t("windFlip")}" aria-label="${t("windFlip")}">⇄</button>
      </div>
    `;
    this.paint();
  }

  private paint(): void {
    const shown = Math.round(this.heading) % 360;
    const out = this.host.querySelector("#windDirOut");
    const slider = this.host.querySelector("#windDirSlider") as HTMLInputElement | null;
    const arrow = this.host.querySelector("#windArrow") as SVGGElement | null;
    if (out) out.textContent = `${shown}°`;
    if (slider && Number(slider.value) !== shown) slider.value = String(shown);
    if (arrow) arrow.setAttribute("transform", `rotate(${this.heading} 24 24)`);
    this.host.querySelector("#windLeft")?.classList.toggle("active", near(this.heading, 180));
    this.host.querySelector("#windRight")?.classList.toggle("active", near(this.heading, 0));
  }

  private onClick(ev: Event): void {
    const id = (ev.target as HTMLElement).closest("button")?.id;
    if (id === "windLeft") this.setHeading(180);
    if (id === "windRight") this.setHeading(0);
    if (id === "windFlip") this.setHeading(this.heading + 180);
  }

  private onInput(ev: Event): void {
    const el = ev.target as HTMLInputElement;
    if (el.id === "windDirSlider") this.setHeading(Number(el.value));
  }

  private onKey(ev: KeyboardEvent): void {
    const dial = (ev.target as HTMLElement).closest("#windDial");
    if (!dial) return;
    const step = ev.shiftKey ? 15 : 5;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
      ev.preventDefault();
      this.setHeading(this.heading + step);
    }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
      ev.preventDefault();
      this.setHeading(this.heading - step);
    }
  }

  private onPointer(ev: PointerEvent): void {
    const dial = (ev.target as HTMLElement).closest("#windDial") as HTMLElement | null;
    if (!dial) return;
    ev.preventDefault();
    this.dragging = true;
    dial.setPointerCapture(ev.pointerId);
    this.aim(ev, dial);
  }

  private onDrag(ev: PointerEvent): void {
    if (!this.dragging) return;
    const dial = this.host.querySelector("#windDial") as HTMLElement | null;
    if (dial) this.aim(ev, dial);
  }

  private aim(ev: PointerEvent, dial: HTMLElement): void {
    const r = dial.getBoundingClientRect();
    const dx = ev.clientX - (r.left + r.width / 2);
    const dy = ev.clientY - (r.top + r.height / 2);
    if (dx * dx + dy * dy < 16) return;
    this.setHeading(headingOf(dx, dy));
  }
}

const near = (heading: number, target: number): boolean => {
  const d = Math.abs(wrapHeading(heading) - target);
  return Math.min(d, 360 - d) < 8;
};
