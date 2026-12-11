import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Lens } from '../core/lens';
import { Appearance, Material, ThemeService } from '../core/theme';
import { Icon } from './icon';
import { Segment, Segmented } from './segmented';

/** Gap between the button and the panel, px. */
const GAP = 8;
/** Closest the panel may come to the window's edge, px. */
const MARGIN = 8;

/**
 * Appearance: choose the material (Classic or Liquid Glass) by its picture, and light/dark.
 *
 * The panel is a native popover, so it sits above everything (the sidebar can't clip it) and
 * closes on Esc or a click elsewhere without any code here. It opens towards the side of the
 * window with more room and grows out of its button.
 */
@Component({
  selector: 'app-display-settings',
  imports: [Icon, Lens, Segmented],
  template: `
    <button #trigger type="button" class="trigger glow" [class.open]="open()" popovertarget="display-panel" title="Appearance">
      <app-icon name="appearance" [size]="16" />
      <span class="text">Appearance</span>
    </button>
    <div
      #panel
      id="display-panel"
      class="panel"
      popover="auto"
      role="dialog"
      aria-labelledby="display-style-h"
      appLens
      [lensBezel]="14"
      [lensDepth]="8"
      (beforetoggle)="onBeforeToggle($event)"
      (toggle)="open.set($any($event).newState === 'open')"
    >
      <h2 id="display-style-h" class="head">Style</h2>
      <div class="tiles" role="radiogroup" aria-labelledby="display-style-h">
        @for (s of materials; track s.value; let i = $index) {
          <button
            type="button"
            role="radio"
            class="tile"
            [attr.aria-checked]="theme.material() === s.value"
            [attr.tabindex]="theme.material() === s.value ? 0 : -1"
            (click)="theme.setMaterial(s.value)"
            (keydown)="onTileKey($event, i)"
          >
            <span [class]="'preview ' + s.value" aria-hidden="true">
              <span class="p-side"></span>
              <span class="p-bar"></span>
              <span class="p-card"></span>
            </span>
            <span class="name">{{ s.label }}</span>
          </button>
        }
      </div>
      <h2 id="display-appearance-h" class="head">Appearance</h2>
      <app-segmented ariaLabel="Appearance" [options]="appearances" [value]="theme.appearance()" (valueChange)="theme.setAppearance($event)" />
    </div>
  `,
  styles: `
    :host { display: block; }
    .trigger {
      all: unset; box-sizing: border-box; position: relative; display: flex; align-items: center; gap: 0.625rem;
      width: 100%; height: 2rem; padding: 0 0.625rem; border-radius: 8px; cursor: pointer;
      font-size: 0.875rem; letter-spacing: -0.006em; color: var(--label-2);
      transition: background-color 120ms ease-out, color 120ms ease-out;
    }
    .trigger:hover, .trigger.open { background: var(--fill); color: var(--label); }
    .trigger:active { background: var(--fill-2); }
    .trigger:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 45%, transparent); }

    .panel {
      position: fixed; inset: auto; left: var(--x, 0); top: var(--top, auto); bottom: var(--bottom, auto);
      width: 17.5rem; margin: 0; padding: 0.875rem; border: 0; overflow: visible;
      border-radius: var(--radius-pop); color: var(--label);
      background: var(--material-heavy);
      backdrop-filter: var(--lens,) var(--blur-chrome); -webkit-backdrop-filter: var(--blur-chrome);
      box-shadow: var(--pop-shadow);
      /* Grows out of the button (origin set when it opens), and returns the same way. */
      transform-origin: var(--origin, 0 100%);
      opacity: 0; transform: scale(var(--pop-scale)); filter: blur(6px);
      transition: opacity 160ms var(--ease), transform 200ms var(--ease), filter 160ms var(--ease),
        overlay 200ms allow-discrete, display 200ms allow-discrete;
    }
    .panel:popover-open {
      opacity: 1; transform: none; filter: none;
      transition: opacity 200ms var(--ease), transform var(--arrive), filter 200ms var(--ease),
        overlay 200ms allow-discrete, display 200ms allow-discrete;
    }
    @starting-style { .panel:popover-open { opacity: 0; transform: scale(var(--pop-scale)); filter: blur(6px); } }

    .head { margin: 0 0 0.5rem; font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.02em; color: var(--label-2); }
    .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 1rem; }
    .tile {
      all: unset; display: grid; gap: 0.375rem; justify-items: center; cursor: pointer;
      font-size: 0.75rem; color: var(--label); transition: transform 100ms ease-out;
    }
    .tile:active { transform: scale(0.97); }
    .tile[aria-checked='true'] .name { font-weight: 600; }
    .tile:focus-visible { box-shadow: none; }
    app-segmented { display: block; }

    /* Each picture shows its own look (in the current light/dark), whatever is on now. */
    .preview {
      position: relative; display: block; width: 100%; aspect-ratio: 16 / 10; border-radius: 8px; overflow: hidden;
      box-shadow: 0 0 0 0.5px var(--separator);
      transition: box-shadow 150ms ease-out;
    }
    .tile[aria-checked='true'] .preview { box-shadow: 0 0 0 2px var(--accent); }
    .tile:focus-visible .preview { box-shadow: 0 0 0 2px var(--accent), 0 0 0 5px color-mix(in srgb, var(--accent) 35%, transparent); }
    .preview span { position: absolute; display: block; }
    .classic { background: light-dark(#fff, #1c1c1e); }
    .classic .p-side { left: 0; top: 0; bottom: 0; width: 30%; background: light-dark(#f1f1f4, #2a2a2e); box-shadow: 0.5px 0 0 light-dark(rgba(0,0,0,.08), rgba(255,255,255,.08)); }
    .classic .p-bar { left: 38%; right: 8%; top: 12%; height: 11%; border-radius: 3px; background: light-dark(rgba(118,118,128,.12), rgba(118,118,128,.28)); }
    .classic .p-card { left: 38%; right: 8%; top: 32%; bottom: 14%; border-radius: 4px; background: light-dark(#fff, #242427); box-shadow: 0 0 0 0.5px light-dark(rgba(0,0,0,.12), rgba(255,255,255,.08)); }
    /* Liquid Glass in miniature: a neutral window, a sidebar floating inset, a capsule toolbar. */
    .liquid { background: light-dark(#f5f5f7, #0e0e10); }
    .liquid .p-side, .liquid .p-bar {
      background: light-dark(rgba(255,255,255,.85), rgba(58,58,62,.7));
      box-shadow: inset 0 0.5px 0 light-dark(#fff, rgba(255,255,255,.12)), 0 0 0 0.5px light-dark(rgba(0,0,0,.1), rgba(255,255,255,.08)), 0 1px 3px rgba(0,0,0,.08);
    }
    .liquid .p-side { left: 4%; top: 6%; bottom: 6%; width: 26%; border-radius: 4px; }
    .liquid .p-bar { left: 38%; right: 8%; top: 12%; height: 11%; border-radius: 99px; }
    .liquid .p-card { left: 38%; right: 8%; top: 32%; bottom: 14%; border-radius: 4px; background: light-dark(#fff, #1c1c1e); box-shadow: 0 0 0 0.5px light-dark(rgba(0,0,0,.08), rgba(255,255,255,.06)); }

    @media (max-width: 760px) {
      .trigger { width: 2.25rem; height: 2.25rem; padding: 0; justify-content: center; border-radius: 980px; }
      .text { display: none; }
    }
    /* Liquid Glass phone layout: the button is the last item of the floating tab bar. */
    @media (max-width: 760px) {
      :host-context([data-material='liquid']) .trigger { width: 3rem; height: 2.75rem; }
    }
    @media (prefers-reduced-transparency: reduce) { .panel { backdrop-filter: none; -webkit-backdrop-filter: none; } }
  `,
})
export class DisplaySettings {
  readonly theme = inject(ThemeService);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  readonly open = signal(false);
  readonly materials: Segment<Material>[] = [
    { value: 'classic', label: 'Classic' },
    { value: 'liquid', label: 'Liquid Glass' },
  ];
  readonly appearances: Segment<Appearance>[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  /** ←/→ move between the two pictures, like any radio group. */
  onTileKey(e: KeyboardEvent, i: number): void {
    const n = this.materials.length;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) {
      return;
    }
    e.preventDefault();
    const next = (i + step + n) % n;
    this.theme.setMaterial(this.materials[next].value);
    this.panel().nativeElement.querySelectorAll<HTMLElement>('.tile')[next]?.focus();
  }

  /**
   * Place the panel before it shows (no first frame in the wrong spot): above the button when it
   * sits in the lower half of the window, otherwise below; kept inside the window horizontally.
   */
  onBeforeToggle(e: Event): void {
    if ((e as Event & { newState?: string }).newState !== 'open') {
      return;
    }
    const panel = this.panel().nativeElement;
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const width = parseFloat(getComputedStyle(panel).width) || 280;
    const x = Math.round(Math.min(Math.max(MARGIN, r.left), window.innerWidth - width - MARGIN));
    const above = r.top + r.height / 2 > window.innerHeight / 2;
    panel.style.setProperty('--x', `${x}px`);
    panel.style.setProperty('--top', above ? 'auto' : `${Math.round(r.bottom + GAP)}px`);
    panel.style.setProperty('--bottom', above ? `${Math.round(window.innerHeight - r.top + GAP)}px` : 'auto');
    panel.style.setProperty('--origin', `${Math.round(r.left + r.width / 2 - x)}px ${above ? '100%' : '0'}`);
  }
}
