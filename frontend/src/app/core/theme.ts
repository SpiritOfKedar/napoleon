import { Injectable, signal } from '@angular/core';
import { reducedMotion } from './spring';

/** What the app's chrome is made of: the original frosted material, or Liquid Glass. */
export type Material = 'classic' | 'liquid';
/** Light/dark: follow the system, or pin one. */
export type Appearance = 'auto' | 'light' | 'dark';

export const MATERIAL_KEY = 'napoleon.material';
export const APPEARANCE_KEY = 'napoleon.appearance';
export const DEFAULT_MATERIAL: Material = 'liquid';

const MATERIALS: readonly Material[] = ['classic', 'liquid'];
const APPEARANCES: readonly Appearance[] = ['auto', 'light', 'dark'];

/** Interactive glass that lights up where it is pressed (Liquid Glass only). */
const GLOW_TARGETS = '.btn:not(.plain), .glow';

/**
 * The app's look. Both choices live on <html> as data-material and data-appearance, so every
 * style can follow them with plain CSS; they persist per browser, and index.html applies them
 * before first paint so a reload never flashes the other look. Switching cross-fades the whole
 * page (a view transition) rather than snapping, unless the user prefers reduced motion.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly material = signal<Material>(read(MATERIAL_KEY, MATERIALS, DEFAULT_MATERIAL));
  readonly appearance = signal<Appearance>(read(APPEARANCE_KEY, APPEARANCES, 'auto'));

  constructor() {
    this.apply();
    if (typeof document !== 'undefined') {
      document.addEventListener('pointermove', this.light, { passive: true });
    }
  }

  setMaterial(m: Material): void {
    if (m !== this.material()) {
      this.change(() => {
        this.material.set(m);
        write(MATERIAL_KEY, m);
      });
    }
  }

  setAppearance(a: Appearance): void {
    if (a !== this.appearance()) {
      this.change(() => {
        this.appearance.set(a);
        write(APPEARANCE_KEY, a);
      });
    }
  }

  private change(update: () => void): void {
    const run = () => {
      update();
      this.apply();
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (typeof doc.startViewTransition === 'function' && !reducedMotion()) {
      doc.startViewTransition(run);
    } else {
      run();
    }
  }

  private apply(): void {
    const root = document.documentElement;
    root.dataset['material'] = this.material();
    const a = this.appearance();
    if (a === 'auto') {
      delete root.dataset['appearance'];
    } else {
      root.dataset['appearance'] = a;
    }
  }

  /** Light from within: tracks the pointer over interactive glass, so a press glows at that point. */
  private readonly light = (e: PointerEvent): void => {
    if (this.material() !== 'liquid' || e.pointerType === 'touch') {
      return;
    }
    const el = (e.target as Element | null)?.closest?.(GLOW_TARGETS) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
      el.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
    }
  };
}

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback; // storage blocked (privacy mode): the default look, not an error
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}
