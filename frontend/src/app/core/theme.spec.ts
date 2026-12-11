import { TestBed } from '@angular/core/testing';
import { APPEARANCE_KEY, DEFAULT_MATERIAL, MATERIAL_KEY, ThemeService } from './theme';

/** In-memory Storage: under recent Node, the test environment's global localStorage is unset. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

describe('ThemeService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    delete root.dataset['material'];
    delete root.dataset['appearance'];
  });

  afterEach(() => vi.unstubAllGlobals());

  it('falls back to the defaults when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    const theme = TestBed.inject(ThemeService);
    expect(theme.material()).toBe(DEFAULT_MATERIAL);
    theme.setMaterial('classic'); // still applies for this visit
    expect(root.dataset['material']).toBe('classic');
  });

  it('starts with the default look and follows the system appearance', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.material()).toBe(DEFAULT_MATERIAL);
    expect(root.dataset['material']).toBe(DEFAULT_MATERIAL);
    expect(theme.appearance()).toBe('auto');
    expect(root.dataset['appearance']).toBeUndefined();
  });

  it('restores saved choices and ignores unknown values', () => {
    localStorage.setItem(MATERIAL_KEY, 'classic');
    localStorage.setItem(APPEARANCE_KEY, 'sepia');
    const theme = TestBed.inject(ThemeService);
    expect(theme.material()).toBe('classic');
    expect(theme.appearance()).toBe('auto');
  });

  it('applies and saves a new material', () => {
    const theme = TestBed.inject(ThemeService);
    theme.setMaterial('classic');
    expect(root.dataset['material']).toBe('classic');
    expect(localStorage.getItem(MATERIAL_KEY)).toBe('classic');
    theme.setMaterial('liquid');
    expect(root.dataset['material']).toBe('liquid');
  });

  it('pins light or dark, and clears the pin for auto', () => {
    const theme = TestBed.inject(ThemeService);
    theme.setAppearance('dark');
    expect(root.dataset['appearance']).toBe('dark');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('dark');
    theme.setAppearance('auto');
    expect(root.dataset['appearance']).toBeUndefined();
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('auto');
  });
});
