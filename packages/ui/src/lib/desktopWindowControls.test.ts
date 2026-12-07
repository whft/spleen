import { describe, expect, test } from 'bun:test';

import {
  DEFAULT_DESKTOP_WINDOW_CONTROLS_POSITION,
  getDesktopWindowControlsOrder,
  normalizeDesktopWindowControlsPosition,
  resolveDesktopWindowControlsSide,
} from './desktop';

describe('desktop window controls position', () => {
  test('defaults to left', () => {
    expect(DEFAULT_DESKTOP_WINDOW_CONTROLS_POSITION).toBe('left');
    expect(resolveDesktopWindowControlsSide(undefined)).toBe('left');
    expect(resolveDesktopWindowControlsSide('right')).toBe('right');
    expect(resolveDesktopWindowControlsSide('left')).toBe('left');
  });

  test('maps legacy auto to left', () => {
    expect(normalizeDesktopWindowControlsPosition('auto')).toBe('left');
    expect(normalizeDesktopWindowControlsPosition('left')).toBe('left');
    expect(normalizeDesktopWindowControlsPosition('right')).toBe('right');
    expect(normalizeDesktopWindowControlsPosition('invalid')).toEqual(undefined);
  });

  test('left uses macOS traffic-light order', () => {
    expect(getDesktopWindowControlsOrder('left')).toEqual(['close', 'minimize', 'maximize']);
  });

  test('right uses Windows order', () => {
    expect(getDesktopWindowControlsOrder('right')).toEqual(['minimize', 'maximize', 'close']);
  });
});
