import { Component, DestroyRef, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { Lens } from '../core/lens';

export interface Segment<T extends string = string> {
  value: T;
  label: string;
}

/** How long the Liquid Glass thumb stays lifted while it travels. */
const LIFT_MS = 240;

/**
 * A segmented control: a row of mutually exclusive choices with a sliding thumb behind the
 * current one. It's a radio group, so it is one Tab stop and ←/→ move the choice.
 *
 * In Liquid Glass the thumb swells slightly while it travels and settles as it arrives.
 */
@Component({
  selector: 'app-segmented',
  imports: [Lens],
  template: `
    <div class="track" appLens [lensBezel]="8" [lensDepth]="6" role="radiogroup" [attr.aria-label]="ariaLabel()" [class.moving]="moving()" [style.--count]="options().length">
      <span class="thumb" aria-hidden="true" [style.transform]="'translateX(' + index() * 100 + '%)'"></span>
      @for (o of options(); track o.value; let i = $index) {
        <button
          type="button"
          role="radio"
          class="glow"
          [attr.aria-checked]="o.value === value()"
          [attr.tabindex]="i === focusIndex() ? 0 : -1"
          [class.on]="o.value === value()"
          (click)="choose(o.value)"
          (keydown)="onKey($event, i)"
        >
          {{ o.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .track {
      position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
      padding: 2px; border-radius: 9px; background: var(--fill);
    }
    button {
      all: unset; position: relative; z-index: 1; padding: 0.3125rem 0.875rem; border-radius: 7px; text-align: center;
      font-size: 0.8125rem; color: var(--label); cursor: pointer; white-space: nowrap; transition: transform 100ms ease-out;
    }
    button:active { transform: scale(0.96); }
    button.on { font-weight: 600; }
    button:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 45%, transparent); }
    .thumb {
      position: absolute; top: 2px; bottom: 2px; left: 2px; width: calc((100% - 4px) / var(--count)); border-radius: 7px;
      background: var(--thumb); box-shadow: var(--thumb-edge);
      transition: transform 320ms var(--ease);
    }

    /* Liquid Glass: a capsule track of clear glass, and a thumb that lifts while it travels. */
    :host-context([data-material='liquid']) .track {
      padding: 3px; border-radius: 980px;
      background: var(--glass); box-shadow: var(--glass-edge), var(--glass-shadow);
      backdrop-filter: var(--lens,) var(--blur-glass); -webkit-backdrop-filter: var(--blur-glass);
    }
    :host-context([data-material='liquid']) button { height: 1.875rem; line-height: 1.875rem; padding: 0 1rem; border-radius: 980px; }
    :host-context([data-material='liquid']) .thumb {
      top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / var(--count)); border-radius: 980px;
      transition: transform var(--arrive), scale 320ms var(--spring);
    }
    :host-context([data-material='liquid']) .moving .thumb { scale: 1.04 1.08; transition: transform var(--arrive), scale 120ms ease-out; }
    @media (prefers-reduced-motion: reduce) { .moving .thumb { scale: none !important; } }
  `,
})
export class Segmented<T extends string = string> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly options = input.required<Segment<T>[]>();
  readonly value = model.required<T>();
  readonly ariaLabel = input('Choose');

  readonly moving = signal(false);
  readonly index = computed(() => Math.max(0, this.options().findIndex((o) => o.value === this.value())));
  /** The one button in the Tab order: the chosen one (or the first, before anything is chosen). */
  readonly focusIndex = computed(() => this.index());

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  choose(v: T): void {
    if (v === this.value()) {
      return;
    }
    this.value.set(v);
    this.moving.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.moving.set(false), LIFT_MS);
  }

  onKey(e: KeyboardEvent, i: number): void {
    const n = this.options().length;
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : -1;
    if (next < 0) {
      return;
    }
    e.preventDefault();
    this.choose(this.options()[next].value);
    this.host.nativeElement.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
  }
}
