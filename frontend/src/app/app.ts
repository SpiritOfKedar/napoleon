import { Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationError, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MediaStore } from './core/media-store';
import { ThemeService } from './core/theme';
import { formatDuration } from './core/time';
import { ConfirmDialog } from './shared/confirm-dialog';
import { DisplaySettings } from './shared/display-settings';
import { Icon } from './shared/icon';

/** How long the Liquid Glass thumb stays lifted while it travels (as in the segmented control). */
const LIFT_MS = 240;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, ConfirmDialog, DisplaySettings],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <a routerLink="/search" class="brand">Napoleon</a>
        <nav #nav aria-label="Main">
          <!-- One highlight for the whole bar, slid under whichever tab is active. -->
          <span #thumb class="thumb" aria-hidden="true"></span>
          <a class="glow" routerLink="/search" routerLinkActive="active" ariaCurrentWhenActive="page" (isActiveChange)="placeThumb(true)"><app-icon name="search" /><span>Search</span></a>
          <a class="glow" routerLink="/library" routerLinkActive="active" ariaCurrentWhenActive="page" (isActiveChange)="placeThumb(true)"><app-icon name="library" /><span>Library</span></a>
          <a class="glow" routerLink="/upload" routerLinkActive="active" ariaCurrentWhenActive="page" (isActiveChange)="placeThumb(true)"><app-icon name="upload" /><span>Upload</span></a>
        </nav>

        @if (store.indexed().length) {
          <section class="recordings" aria-labelledby="rec-h">
            <h2 id="rec-h" class="section">Recordings</h2>
            <ul>
              @for (m of store.indexed(); track m.id) {
                <li>
                  <a [routerLink]="['/player', m.id]" routerLinkActive="active" [title]="m.filename">
                    <app-icon [name]="m.contentType?.startsWith('video/') ? 'film' : 'waveform'" [size]="16" />
                    <span class="name">{{ m.filename }}</span>
                    <span class="dur">{{ dur(m.durationSec) }}</span>
                  </a>
                </li>
              }
            </ul>
          </section>
        }

        <div class="foot"><app-display-settings /></div>
      </aside>
      <main class="main">
        <router-outlet />
      </main>
    </div>
    <app-confirm-dialog />
  `,
  styles: `
    .shell { display: grid; grid-template-columns: 15rem minmax(0, 1fr); min-height: 100vh; }
    .sidebar {
      position: sticky; top: 0; height: 100vh; overflow-y: auto;
      /* Top padding puts the name on the same line as the toolbar's controls (centred at 28px). */
      padding: 0.9375rem 0.75rem 0.75rem; display: flex; flex-direction: column; gap: 1.25rem;
      background: var(--material-heavy);
      backdrop-filter: var(--blur-chrome); -webkit-backdrop-filter: var(--blur-chrome);
      box-shadow: inset -1px 0 0 var(--separator);
    }
    .brand {
      padding: 0 0.625rem; color: var(--label); font-family: var(--font-display);
      font-size: 1.0625rem; font-weight: 700; letter-spacing: -0.02em;
    }
    nav, ul { display: flex; flex-direction: column; gap: 1px; }
    ul { list-style: none; margin: 0; padding: 0; }
    nav a, li a {
      position: relative; display: flex; align-items: center; gap: 0.625rem; height: 2rem; padding: 0 0.625rem; border-radius: 8px;
      color: var(--label); font-size: 0.875rem; letter-spacing: -0.006em;
      transition: background-color 120ms ease-out, box-shadow 120ms ease-out;
    }
    nav a app-icon, li a app-icon { color: var(--accent); }
    /* Hover only where there is a pointer: on touch screens :hover sticks to the last tapped tab. */
    @media (hover: hover) {
      nav a:hover, li a:hover { background: var(--fill); }
      nav a.active:hover { background: none; }
    }
    nav a:active, li a:active { background: var(--fill-2); }
    li a.active { background: var(--selected); box-shadow: var(--selected-edge); }
    nav a.active, li a.active { font-weight: 600; }

    /* The active tab's highlight is one element that travels between tabs (placeThumb()). */
    nav { position: relative; }
    nav a { z-index: 1; }
    .thumb {
      position: absolute; top: 0; left: 0; z-index: 0; pointer-events: none; opacity: 0;
      border-radius: 8px; background: var(--selected); box-shadow: var(--selected-edge);
      transition: translate 320ms var(--ease), width 320ms var(--ease), height 320ms var(--ease), opacity 160ms ease-out;
    }
    .thumb.shown { opacity: 1; }
    /* .instant (appearing, or re-placed after a layout change) jumps there; only the fade animates.
       Its rule follows the Liquid Glass ones below so that it wins over them. */
    .section { margin: 0 0 0.25rem; padding: 0 0.625rem; font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.02em; color: var(--label-2); }
    .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dur { font-size: 0.75rem; color: var(--label-2); font-variant-numeric: tabular-nums; }
    .foot { margin-top: auto; }
    .main { min-width: 0; }

    /* Liquid Glass: the sidebar floats inset from the window as one pane of glass. Its rows keep
       their 8px corners: the pane's 16px radius minus its 8px padding, so the curves are concentric. */
    :host-context([data-material='liquid']) .sidebar {
      top: 0.5rem; height: calc(100vh - 1rem); margin: 0.5rem 0 0.5rem 0.5rem; padding: 0.6875rem 0.5rem 0.5rem;
      border-radius: var(--radius-panel); box-shadow: var(--glass-edge), var(--glass-shadow);
    }
    /* Liquid Glass: the thumb travels on the look's spring and swells slightly while it moves,
       like the segmented control's. */
    :host-context([data-material='liquid']) .thumb {
      transition: translate var(--arrive), width var(--arrive), height var(--arrive), scale 320ms var(--spring), opacity 160ms ease-out;
    }
    :host-context([data-material='liquid']) nav.moving .thumb {
      scale: 1.06 1.12;
      transition: translate var(--arrive), width var(--arrive), height var(--arrive), scale 120ms ease-out, opacity 160ms ease-out;
    }
    /* After the look's rules, so that jumping wins over them. */
    :host .thumb.instant { transition: opacity 160ms ease-out; }
    @media (prefers-reduced-motion: reduce) { nav.moving .thumb { scale: none !important; } }

    @media (max-width: 760px) {
      /* The bar keeps its own height; the page takes whatever is left. */
      .shell { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      .sidebar {
        position: sticky; z-index: 10; height: auto; flex-direction: row; align-items: center; justify-content: space-between;
        padding: 0.5rem 1rem; gap: 0.5rem; box-shadow: inset 0 -1px 0 var(--separator);
      }
      nav { flex-direction: row; }
      nav a span { display: none; }
      .recordings { display: none; }
      .foot { margin-top: 0; }

      /* Liquid Glass on a phone: navigation is a floating capsule at the bottom, like a tab bar. */
      :host-context([data-material='liquid']) .sidebar {
        position: fixed; top: auto; left: 50%; bottom: calc(0.875rem + env(safe-area-inset-bottom));
        translate: -50% 0; width: max-content; height: auto; margin: 0; padding: 0.3125rem; gap: 0.125rem;
        border-radius: 980px; overflow: visible;
      }
      :host-context([data-material='liquid']) .brand { display: none; }
      :host-context([data-material='liquid']) nav { gap: 0.125rem; }
      :host-context([data-material='liquid']) nav a {
        flex-direction: column; justify-content: center; gap: 0.0625rem; width: 4.5rem; height: 2.75rem; padding: 0;
        border-radius: 980px; font-size: 0.625rem; font-weight: 500; letter-spacing: 0;
      }
      :host-context([data-material='liquid']) nav a span { display: block; }
      :host-context([data-material='liquid']) nav a.active { color: var(--accent); font-weight: 600; }
      /* Labels and icons change colour as the thumb arrives, not before it sets off. */
      :host-context([data-material='liquid']) nav a { transition: background-color 120ms ease-out, color 200ms ease-out 80ms; }
      :host-context([data-material='liquid']) .thumb { border-radius: 980px; }
      :host-context([data-material='liquid']) .foot ::ng-deep .trigger { border-radius: 980px; }
    }
    @media (prefers-reduced-transparency: reduce) { .sidebar { backdrop-filter: none; -webkit-backdrop-filter: none; } }
  `,
})
export class App {
  readonly store = inject(MediaStore);
  readonly dur = formatDuration;

  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  private readonly thumb = viewChild.required<ElementRef<HTMLElement>>('thumb');
  private pending = false;
  private animateNext = false;
  private targetUrl: string | null = null;
  /** Where the thumb was last put, to tell a real move from a repeat. */
  private placed = '';
  private liftTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(ThemeService); // applies the saved look and lights glass under the pointer
    this.store.refresh();

    const destroyRef = inject(DestroyRef);
    // Move as soon as a navigation starts, not when it ends: the first visit to a page waits for
    // its code to load, and a tab should answer the tap. If the navigation doesn't happen after
    // all, the highlight goes back to the tab that is still active.
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((e) => {
        if (e instanceof NavigationStart) {
          this.placeThumb(true, e.url);
        } else if (e instanceof NavigationCancel || e instanceof NavigationError) {
          this.placeThumb(true);
        }
      });
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return; // jsdom
      }
      // The bar changes shape between sidebar, top bar and floating capsule (and with the look):
      // follow the active tab there without animating.
      const resize = new ResizeObserver(() => this.placeThumb(false));
      resize.observe(this.nav().nativeElement);
      destroyRef.onDestroy(() => {
        resize.disconnect();
        clearTimeout(this.liftTimer);
      });
    });
  }

  /**
   * Moves the highlight under the tab for `url` (a navigation that has just started), or else
   * under the active tab; it fades out when there is none (the player). Calls in one task are
   * gathered into one move (a microtask, so it doesn't wait for the next frame): the tabs report
   * becoming active and inactive one at a time.
   */
  placeThumb(animate: boolean, url?: string): void {
    this.animateNext ||= animate;
    if (url !== undefined) {
      this.targetUrl = url;
    } else if (animate) {
      this.targetUrl = null; // a tab changed state, or a navigation fell through: trust .active
    }
    if (this.pending) {
      return;
    }
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      const nav = this.nav().nativeElement;
      const thumb = this.thumb().nativeElement;
      const animated = this.animateNext;
      const path = this.targetUrl?.split(/[?#]/)[0];
      this.animateNext = false;
      this.targetUrl = null;

      const tab = path !== undefined
        ? Array.from(nav.querySelectorAll<HTMLElement>('a')).find((a) => a.getAttribute('href') === path)
        : nav.querySelector<HTMLElement>('a.active');
      const shown = thumb.classList.contains('shown');
      if (!tab) {
        thumb.classList.remove('shown');
        return;
      }
      // Bounding boxes, not offsetLeft/Top: those round to whole pixels.
      const n = nav.getBoundingClientRect();
      const t = tab.getBoundingClientRect();
      const place = `${t.left - n.left}px ${t.top - n.top}px ${t.width}px ${t.height}px`;
      if (shown && place === this.placed) {
        return; // already there (the navigation that moved it has just finished)
      }
      this.placed = place;
      const slide = animated && shown;
      thumb.classList.toggle('instant', !slide);
      thumb.style.translate = `${t.left - n.left}px ${t.top - n.top}px`;
      thumb.style.width = `${t.width}px`;
      thumb.style.height = `${t.height}px`;
      thumb.classList.add('shown');
      if (slide) {
        nav.classList.add('moving');
        clearTimeout(this.liftTimer);
        this.liftTimer = setTimeout(() => nav.classList.remove('moving'), LIFT_MS);
      } else {
        void thumb.offsetWidth; // commit the jump before transitions come back
        thumb.classList.remove('instant');
      }
    });
  }
}
