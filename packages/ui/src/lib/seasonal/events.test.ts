import { describe, expect, test } from 'bun:test';

import { activeSeasonalEvent } from './events';

// Local time, the way the app reads the clock.
const on = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);
const NORTH = 'Europe/Berlin';
const SOUTH = 'Australia/Sydney';
const idOn = (year: number, month: number, day: number, zone = NORTH) => activeSeasonalEvent(on(year, month, day), zone)?.id ?? null;

describe('activeSeasonalEvent', () => {
  test('winter holidays run from December 1st to January 6th with a snow cap', () => {
    expect(idOn(2026, 11, 30)).toBeNull();
    expect(idOn(2026, 12, 1)).toBe('winterHolidays');
    expect(idOn(2026, 12, 24)).toBe('winterHolidays');
    expect(idOn(2027, 1, 6)).toBe('winterHolidays');
    expect(idOn(2027, 1, 7)).toBeNull();
    expect(activeSeasonalEvent(on(2026, 12, 24), NORTH)?.composerEdge).toBe('snowcap');
  });

  test('New Year wraps over the year and beats the winter holidays, keeping the snow cap', () => {
    expect(idOn(2026, 12, 30)).toBe('winterHolidays');
    expect(idOn(2026, 12, 31)).toBe('newYear');
    expect(idOn(2027, 1, 1)).toBe('newYear');
    expect(idOn(2027, 1, 2)).toBe('winterHolidays');
    expect(activeSeasonalEvent(on(2027, 1, 1), NORTH)?.composerEdge).toBe('snowcap');
  });

  test('Valentine\'s week ends on the 14th', () => {
    expect(idOn(2026, 2, 9)).toBeNull();
    expect(idOn(2026, 2, 10)).toBe('valentines');
    expect(idOn(2026, 2, 14)).toBe('valentines');
    expect(idOn(2026, 2, 15)).toBeNull();
  });

  test('Lunar New Year runs three days from the first day of the Chinese year', () => {
    expect(idOn(2026, 2, 16)).toBeNull();
    expect(idOn(2026, 2, 17)).toBe('lunarNewYear');
    expect(idOn(2026, 2, 19)).toBe('lunarNewYear');
    expect(idOn(2026, 2, 20)).toBeNull();
  });

  test('northern spring and autumn windows', () => {
    expect(idOn(2026, 3, 19)).toBeNull();
    expect(idOn(2026, 3, 20)).toBe('spring');
    expect(idOn(2026, 4, 20)).toBe('spring');
    expect(idOn(2026, 4, 21)).toBeNull();
    expect(idOn(2026, 9, 21)).toBeNull();
    expect(idOn(2026, 9, 22)).toBe('autumn');
    expect(idOn(2026, 10, 23)).toBe('autumn');
  });

  test('Halloween embers beat the season from October 24th to 31st', () => {
    expect(idOn(2026, 10, 24)).toBe('halloween');
    expect(idOn(2026, 10, 31)).toBe('halloween');
    expect(idOn(2026, 11, 1)).toBeNull();
    expect(idOn(2026, 10, 24, SOUTH)).toBe('halloween');
  });

  test('a southern time zone swaps spring and autumn', () => {
    expect(idOn(2026, 3, 20, SOUTH)).toBe('autumn');
    expect(idOn(2026, 4, 20, SOUTH)).toBe('autumn');
    expect(idOn(2026, 9, 22, SOUTH)).toBe('spring');
    expect(idOn(2026, 10, 23, SOUTH)).toBe('spring');
  });

  test('ordinary days have no effect', () => {
    expect(idOn(2026, 6, 15)).toBeNull();
    expect(idOn(2026, 8, 1, SOUTH)).toBeNull();
  });
});
