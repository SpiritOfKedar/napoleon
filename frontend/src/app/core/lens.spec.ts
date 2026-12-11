import { displacementMap, lensSupported } from './lens';

describe('displacementMap', () => {
  const w = 40;
  const h = 20;
  const map = displacementMap(w, h, 10, 6);
  const px = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return { r: map[i], g: map[i + 1] };
  };

  it('leaves the middle undisturbed', () => {
    expect(px(20, 10)).toEqual({ r: 128, g: 128 });
  });

  it('pulls each edge from further inside', () => {
    // feDisplacementMap samples at x + scale·(R/255 − 0.5): above 128 looks right, below looks left.
    expect(px(0, 10).r).toBeGreaterThan(200); // left edge looks right (inward)
    expect(px(w - 1, 10).r).toBeLessThan(56); // right edge looks left
    expect(px(20, 0).g).toBeGreaterThan(200); // top edge looks down
    expect(px(20, h - 1).g).toBeLessThan(56); // bottom edge looks up
  });

  it('bends most at the rim and fades out across the bezel', () => {
    const atRim = px(0, 10).r - 128;
    const partWay = px(3, 10).r - 128;
    expect(atRim).toBeGreaterThan(partWay);
    expect(partWay).toBeGreaterThan(0);
    expect(px(8, 10).r).toBe(128); // beyond the 6px bezel
  });
});

describe('lensSupported', () => {
  it('is off outside Chromium (jsdom here), so the CSS falls back to plain glass', () => {
    expect(lensSupported()).toBe(false);
  });
});
