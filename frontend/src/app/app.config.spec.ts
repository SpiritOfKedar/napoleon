import { ActivatedRouteSnapshot } from '@angular/router';
import { isTabSwitch } from './app.config';

/** A root snapshot whose leaf route has this path (or none, for the root alone). */
function at(path?: string): ActivatedRouteSnapshot {
  const leaf = { firstChild: null, routeConfig: path === undefined ? null : { path } };
  return { firstChild: path === undefined ? null : leaf, routeConfig: null } as unknown as ActivatedRouteSnapshot;
}

describe('isTabSwitch', () => {
  it('is true between two different tabs, where the bar highlight slides instead of a cross-fade', () => {
    expect(isTabSwitch(at('search'), at('library'))).toBe(true);
    expect(isTabSwitch(at('upload'), at('search'))).toBe(true);
  });

  it('is false within one tab (a new search query) and to or from other pages', () => {
    expect(isTabSwitch(at('search'), at('search'))).toBe(false);
    expect(isTabSwitch(at('search'), at('player/:id'))).toBe(false);
    expect(isTabSwitch(at('player/:id'), at('library'))).toBe(false);
    expect(isTabSwitch(at(), at('search'))).toBe(false);
  });
});
