import { DestroyRef, Directive, ElementRef, Injectable, effect, inject, input, signal, untracked } from '@angular/core';
import { ThemeService } from './theme';

/**
 * Liquid Glass refraction for the web.
 *
 * Real glass doesn't just blur what's behind it: its curved rim bends light, so content near the
 * edge appears pulled inward while the middle stays clear. We get that with an SVG displacement
 * map used as a backdrop-filter. The map is drawn per shape (a rounded rectangle of the element's
 * size): neutral in the middle, and within `bezel` px of the edge each pixel points inward, more
 * strongly the closer it is to the edge.
 *
 * Only Chromium renders SVG filters in backdrop-filter; everywhere else the CSS falls back to a
 * blurred, rim-lit glass without the bending, which is still the right material, just flatter.
 */

/**
 * RGBA pixels of a displacement map for a w×h rounded rectangle of corner radius r.
 * Red/green encode x/y displacement around 128 (no shift); feDisplacementMap reads them.
 */
export function displacementMap(w: number, h: number, r: number, bezel: number): Uint8ClampedArray<ArrayBuffer> {
  const data = new Uint8ClampedArray(w * h * 4);
  const hw = w / 2;
  const hh = h / 2;
  const radius = Math.max(0, Math.min(r, hw, hh));
  const b = Math.max(1, bezel);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Signed distance to a rounded rectangle, and the outward normal at the nearest edge.
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;
      const qx = Math.abs(px) - (hw - radius);
      const qy = Math.abs(py) - (hh - radius);
      let inside: number;
      let nx: number;
      let ny: number;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        inside = radius - len;
        nx = qx / len;
        ny = qy / len;
      } else if (qx > qy) {
        inside = radius - qx;
        nx = 1;
        ny = 0;
      } else {
        inside = radius - qy;
        nx = 0;
        ny = 1;
      }
      nx *= px < 0 ? -1 : 1;
      ny *= py < 0 ? -1 : 1;
      // 1 at the rim, easing to 0 at the bezel's inner edge: a convex lens profile.
      const t = Math.min(1, Math.max(0, 1 - inside / b));
      const m = t * t;
      const i = (y * w + x) * 4;
      // Sample from further inside: displacement opposite the outward normal.
      data[i] = Math.round(127.5 - 127.5 * nx * m);
      data[i + 1] = Math.round(127.5 - 127.5 * ny * m);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return data;
}

/** Whether this browser renders SVG filters as backdrop-filter (Chromium does; others don't). */
export function lensSupported(): boolean {
  if (typeof navigator === 'undefined' || typeof CSS === 'undefined' || !CSS.supports?.('backdrop-filter', 'url(#a)')) {
    return false;
  }
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return brands ? brands.some((b) => b.brand === 'Chromium') : /\bChrome\/\d/.test(navigator.userAgent);
}

interface Entry {
  el: SVGFilterElement;
  refs: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Owns the hidden <svg> of lens filters; identical shapes share one filter. */
@Injectable({ providedIn: 'root' })
export class LensRegistry {
  readonly supported = lensSupported();
  private svg: SVGSVGElement | null = null;
  private readonly entries = new Map<string, Entry>();
  private nextId = 0;

  /** A filter id for this shape; release() it when done. */
  acquire(w: number, h: number, r: number, bezel: number, depth: number): string {
    const key = `${w}x${h}r${r}b${bezel}d${depth}`;
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { el: this.create(`lens-${this.nextId++}`, w, h, r, bezel, depth), refs: 0 };
      this.entries.set(key, entry);
    }
    entry.refs++;
    return entry.el.id;
  }

  release(id: string): void {
    for (const [key, entry] of this.entries) {
      if (entry.el.id === id && --entry.refs <= 0) {
        entry.el.remove();
        this.entries.delete(key);
      }
    }
  }

  private create(id: string, w: number, h: number, r: number, bezel: number, depth: number): SVGFilterElement {
    if (!this.svg) {
      this.svg = document.createElementNS(SVG_NS, 'svg');
      this.svg.setAttribute('aria-hidden', 'true');
      this.svg.setAttribute('width', '0');
      this.svg.setAttribute('height', '0');
      this.svg.style.position = 'absolute';
      document.body.appendChild(this.svg);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')?.putImageData(new ImageData(displacementMap(w, h, r, bezel), w, h), 0, 0);

    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.id = id;
    for (const [k, v] of Object.entries({
      x: '0', y: '0', width: `${w}`, height: `${h}`,
      filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
    })) {
      filter.setAttribute(k, v);
    }
    const image = document.createElementNS(SVG_NS, 'feImage');
    for (const [k, v] of Object.entries({
      href: canvas.toDataURL(), x: '0', y: '0', width: `${w}`, height: `${h}`, preserveAspectRatio: 'none', result: 'map',
    })) {
      image.setAttribute(k, v);
    }
    const displace = document.createElementNS(SVG_NS, 'feDisplacementMap');
    for (const [k, v] of Object.entries({
      in: 'SourceGraphic', in2: 'map', scale: `${depth * 2}`, xChannelSelector: 'R', yChannelSelector: 'G',
    })) {
      displace.setAttribute(k, v);
    }
    filter.append(image, displace);
    this.svg.appendChild(filter);
    return filter;
  }
}

/**
 * Gives an element a refracting rim while the Liquid Glass material is on: sets `--lens` to a
 * filter drawn for its current size and corner radius, which the CSS puts first in its
 * backdrop-filter (`backdrop-filter: var(--lens,) blur(…)`). Redrawn when the element resizes.
 */
@Directive({ selector: '[appLens]' })
export class Lens {
  /** Width of the bending rim, px. */
  readonly lensBezel = input(12);
  /** How far, at most, the rim pulls what's behind it, px. */
  readonly lensDepth = input(8);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const theme = inject(ThemeService);
    const registry = inject(LensRegistry);
    if (!registry.supported || typeof ResizeObserver === 'undefined') {
      return;
    }

    const size = signal({ w: 0, h: 0 });
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      // Coalesce bursts (a window drag) into one redraw per frame.
      frame = requestAnimationFrame(() => {
        const w = Math.round(el.offsetWidth);
        const h = Math.round(el.offsetHeight);
        const s = size();
        if (w !== s.w || h !== s.h) {
          size.set({ w, h });
        }
      });
    });
    observer.observe(el);

    let current: string | null = null;
    effect(() => {
      const { w, h } = size();
      const on = theme.material() === 'liquid' && w > 0 && h > 0;
      const bezel = this.lensBezel();
      const depth = this.lensDepth();
      untracked(() => {
        let next: string | null = null;
        if (on) {
          const r = Math.round(Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2));
          next = registry.acquire(w, h, r, Math.min(bezel, Math.floor(Math.min(w, h) / 2)), depth);
        }
        if (current) {
          registry.release(current);
        }
        current = next;
        if (next) {
          el.style.setProperty('--lens', `url(#${next})`);
        } else {
          el.style.removeProperty('--lens');
        }
      });
    });

    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (current) {
        registry.release(current);
      }
    });
  }
}
