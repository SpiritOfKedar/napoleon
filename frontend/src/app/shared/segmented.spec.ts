import { TestBed } from '@angular/core/testing';
import { Segmented } from './segmented';

describe('Segmented', () => {
  function setup() {
    const fixture = TestBed.createComponent(Segmented);
    fixture.componentRef.setInput('options', [
      { value: 'all', label: 'All' },
      { value: 'ready', label: 'Ready' },
      { value: 'failed', label: 'Failed' },
    ]);
    fixture.componentRef.setInput('value', 'all');
    fixture.componentRef.setInput('ariaLabel', 'Show');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const radios = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[role=radio]'));
    const checked = () => radios().map((r) => r.getAttribute('aria-checked'));
    const key = (i: number, k: string) => {
      radios()[i].dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      fixture.detectChanges();
    };
    return { fixture, el, radios, checked, key };
  }

  it('is one labelled radio group with the current choice checked', () => {
    const { el, checked } = setup();
    expect(el.querySelector('[role=radiogroup]')?.getAttribute('aria-label')).toBe('Show');
    expect(checked()).toEqual(['true', 'false', 'false']);
  });

  it('chooses on click', () => {
    const { fixture, radios, checked } = setup();
    radios()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('failed');
    expect(checked()).toEqual(['false', 'false', 'true']);
  });

  it('is a single Tab stop that arrow keys move, wrapping at the ends', () => {
    const { fixture, radios, key } = setup();
    expect(radios().map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    key(0, 'ArrowLeft');
    expect(fixture.componentInstance.value()).toBe('failed');
    key(2, 'ArrowRight');
    expect(fixture.componentInstance.value()).toBe('all');
    key(0, 'End');
    expect(fixture.componentInstance.value()).toBe('failed');
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, -1, 0]);
  });
});
