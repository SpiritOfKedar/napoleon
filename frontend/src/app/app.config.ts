import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';

import { routes } from './app.routes';

/** The navigation bar's destinations. */
const TABS = new Set(['search', 'library', 'upload']);

function leafPath(route: ActivatedRouteSnapshot): string | undefined {
  while (route.firstChild) {
    route = route.firstChild;
  }
  return route.routeConfig?.path;
}

/**
 * Switching tabs swaps the page at once, as tab bars do; the bar's highlight is what moves. A
 * cross-fade there would show the highlight twice: the old frame's copy fading out beside the one
 * sliding to the new tab.
 */
export function isTabSwitch(from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): boolean {
  const a = leafPath(from);
  const b = leafPath(to);
  return a !== b && a !== undefined && b !== undefined && TABS.has(a) && TABS.has(b);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // A short cross-fade between pages where the browser supports view transitions, except
    // between tabs (see isTabSwitch).
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions({
        onViewTransitionCreated: ({ transition, from, to }) => {
          if (isTabSwitch(from, to)) {
            transition.skipTransition();
          }
        },
      }),
    ),
    // Not withFetch(): upload progress events need the XHR backend.
    provideHttpClient(),
  ],
};
