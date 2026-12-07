import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SpleenIntelligenceLogo } from './SpleenIntelligenceLogo';
import { SPLEEN_LOGO_ART as ART } from './spleenLogoArt';

const browser = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, {
  window: browser,
  document: browser.document,
  navigator: browser.navigator,
  HTMLElement: browser.HTMLElement,
  getComputedStyle: browser.getComputedStyle.bind(browser),
  IS_REACT_ACT_ENVIRONMENT: true,
});

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

test('preserves exact spleen-intelligence path and transitions monochrome to spectral when active', async () => {
  await act(async () => {
    root.render(<SpleenIntelligenceLogo variant="auto" state="idle" />);
  });
  const svg = host.querySelector('svg');
  expect(svg?.getAttribute('viewBox')).toBe(ART.intelligence.viewBox);
  expect(svg?.getAttribute('data-brand-mode')).toBe('monochrome');
  const paths = [...host.querySelectorAll('svg path')].map((p) => p.getAttribute('d'));
  expect(paths.every((d) => d === ART.intelligence.path)).toBe(true);

  await act(async () => {
    root.render(<SpleenIntelligenceLogo variant="auto" state="thinking" />);
  });
  expect(host.querySelector('svg')?.getAttribute('data-brand-mode')).toBe('spectral');
});
