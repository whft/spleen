import { chineseMonthDay, isSouthernZone } from '@/lib/easter-eggs/calendar';

export type SeasonalMark = 'snow' | 'sparkle' | 'heart' | 'petal' | 'leaf' | 'ember';

export interface SeasonalParticles {
  mark: SeasonalMark;
  colors: readonly string[];
  count: number;
  direction: 'down' | 'up';
  speed: number;
  drift: number;
}

export type SeasonalEventId = 'winterHolidays' | 'newYear' | 'lunarNewYear' | 'valentines' | 'spring' | 'autumn' | 'halloween';

export interface SeasonalEvent {
  id: SeasonalEventId;
  priority: number;
  particles: SeasonalParticles;
  composerEdge?: 'snowcap';
}

type MonthDay = readonly [month: number, day: number];

interface DateWindow {
  start: MonthDay;
  end: MonthDay;
}

interface SeasonalEntry extends SeasonalEvent {
  window: DateWindow | ((date: Date) => boolean);
  southern?: DateWindow;
}

const SPRING_NORTH: DateWindow = { start: [3, 20], end: [4, 20] };
const AUTUMN_NORTH: DateWindow = { start: [9, 22], end: [10, 23] };

const LUNAR_NEW_YEAR_DAYS = new Set(['1/1', '1/2', '1/3']);

const SEASONAL_EVENTS: readonly SeasonalEntry[] = [
  {
    id: 'winterHolidays',
    priority: 1,
    window: { start: [12, 1], end: [1, 6] },
    particles: { mark: 'snow', colors: ['--status-info', '--surface-foreground'], count: 70, direction: 'down', speed: 22, drift: 12 },
    composerEdge: 'snowcap',
  },
  {
    id: 'newYear',
    priority: 2,
    window: { start: [12, 31], end: [1, 1] },
    particles: { mark: 'sparkle', colors: ['--status-warning', '--primary-base'], count: 40, direction: 'down', speed: 10, drift: 8 },
    composerEdge: 'snowcap',
  },
  {
    id: 'lunarNewYear',
    priority: 3,
    window: (date) => LUNAR_NEW_YEAR_DAYS.has(chineseMonthDay(date) ?? ''),
    particles: { mark: 'sparkle', colors: ['--status-error', '--status-warning'], count: 40, direction: 'down', speed: 10, drift: 8 },
  },
  {
    id: 'valentines',
    priority: 2,
    window: { start: [2, 10], end: [2, 14] },
    particles: { mark: 'heart', colors: ['--status-error', '--primary-base'], count: 24, direction: 'up', speed: 14, drift: 10 },
  },
  {
    id: 'spring',
    priority: 1,
    window: SPRING_NORTH,
    southern: AUTUMN_NORTH,
    particles: { mark: 'petal', colors: ['--status-error', '--primary-base'], count: 30, direction: 'down', speed: 18, drift: 22 },
  },
  {
    id: 'autumn',
    priority: 1,
    window: AUTUMN_NORTH,
    southern: SPRING_NORTH,
    particles: { mark: 'leaf', colors: ['--status-warning', '--status-error'], count: 26, direction: 'down', speed: 20, drift: 24 },
  },
  {
    id: 'halloween',
    priority: 2,
    window: { start: [10, 24], end: [10, 31] },
    particles: { mark: 'ember', colors: ['--status-warning', '--status-error'], count: 40, direction: 'up', speed: 16, drift: 10 },
  },
];

const ordinal = ([month, day]: MonthDay) => month * 100 + day;

const inWindow = (date: Date, { start, end }: DateWindow): boolean => {
  const today = ordinal([date.getMonth() + 1, date.getDate()]);
  const from = ordinal(start);
  const to = ordinal(end);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
};

export const activeSeasonalEvent = (
  date: Date,
  timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): SeasonalEvent | null => {
  const southern = isSouthernZone(timeZone);
  let active: SeasonalEntry | null = null;
  for (const entry of SEASONAL_EVENTS) {
    const range = southern && entry.southern ? entry.southern : entry.window;
    const inside = typeof range === 'function' ? range(date) : inWindow(date, range);
    if (inside && (!active || entry.priority > active.priority)) active = entry;
  }
  return active;
};
