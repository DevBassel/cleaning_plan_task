import { describe, expect, it } from 'vitest';
import {
  canFrequenciesCoincide,
  doTimeWindowsOverlap,
  evaluateRoomTodayStatus,
  getLocalDayUtcBounds,
  isScheduleApplicableOnDate,
} from '../src/modules/schedules/schedule-status.js';
import type {
  ScanTimestampSample,
  ScheduleResponseItem,
} from '../src/modules/schedules/schedules.types.js';

const ROOM_ID = '10000000-0000-4000-8000-000000000001';
const STAFF_ID = '11111111-1111-4111-8111-111111111111';

function buildSchedule(
  overrides: Partial<ScheduleResponseItem> = {},
): ScheduleResponseItem {
  return {
    id: '20000000-0000-4000-8000-000000000001',
    room_id: ROOM_ID,
    assigned_to: STAFF_ID,
    frequency: 'daily',
    window_start: '09:00:00',
    window_end: '10:00:00',
    start_date: '2026-12-01',
    is_active: true,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function buildScan(
  scannedAt: string,
  id = '30000000-0000-4000-8000-000000000001',
): ScanTimestampSample {
  return {
    id,
    room_id: ROOM_ID,
    user_id: STAFF_ID,
    scanned_at: scannedAt,
  };
}

describe('schedule frequency & today status calculation', () => {
  describe('isScheduleApplicableOnDate across all frequencies', () => {
    it('supports daily, weekdays, and weekends', () => {
      // 2026-12-17 = Thursday, 2026-12-19 = Saturday, 2026-12-20 = Sunday
      const daily = buildSchedule({ frequency: 'daily', start_date: '2026-12-01' });
      const weekdays = buildSchedule({ frequency: 'weekdays', start_date: '2026-12-01' });
      const weekends = buildSchedule({ frequency: 'weekends', start_date: '2026-12-01' });

      expect(isScheduleApplicableOnDate(daily, '2026-12-17')).toBe(true);
      expect(isScheduleApplicableOnDate(daily, '2026-12-19')).toBe(true);

      expect(isScheduleApplicableOnDate(weekdays, '2026-12-17')).toBe(true);
      expect(isScheduleApplicableOnDate(weekdays, '2026-12-19')).toBe(false);
      expect(isScheduleApplicableOnDate(weekdays, '2026-12-20')).toBe(false);

      expect(isScheduleApplicableOnDate(weekends, '2026-12-17')).toBe(false);
      expect(isScheduleApplicableOnDate(weekends, '2026-12-19')).toBe(true);
      expect(isScheduleApplicableOnDate(weekends, '2026-12-20')).toBe(true);
    });

    it('supports weekly and biweekly anchored to start_date', () => {
      // 2026-12-03 is Thursday
      const weekly = buildSchedule({ frequency: 'weekly', start_date: '2026-12-03' });
      const biweekly = buildSchedule({ frequency: 'biweekly', start_date: '2026-12-03' });

      expect(isScheduleApplicableOnDate(weekly, '2026-12-03')).toBe(true);
      expect(isScheduleApplicableOnDate(weekly, '2026-12-10')).toBe(true);
      expect(isScheduleApplicableOnDate(weekly, '2026-12-17')).toBe(true);
      expect(isScheduleApplicableOnDate(weekly, '2026-12-18')).toBe(false);

      expect(isScheduleApplicableOnDate(biweekly, '2026-12-03')).toBe(true);
      expect(isScheduleApplicableOnDate(biweekly, '2026-12-10')).toBe(false);
      expect(isScheduleApplicableOnDate(biweekly, '2026-12-17')).toBe(true);
      expect(isScheduleApplicableOnDate(biweekly, '2026-12-24')).toBe(false);
    });

    it('supports monthly including end-of-month clamping', () => {
      const monthly15 = buildSchedule({ frequency: 'monthly', start_date: '2026-01-15' });
      expect(isScheduleApplicableOnDate(monthly15, '2026-12-15')).toBe(true);
      expect(isScheduleApplicableOnDate(monthly15, '2026-12-16')).toBe(false);

      // Anchored on Jan 31 -> clamps to Feb 28 in non-leap year 2026 and Apr 30
      const monthly31 = buildSchedule({ frequency: 'monthly', start_date: '2026-01-31' });
      expect(isScheduleApplicableOnDate(monthly31, '2026-02-28')).toBe(true);
      expect(isScheduleApplicableOnDate(monthly31, '2026-02-27')).toBe(false);
      expect(isScheduleApplicableOnDate(monthly31, '2026-04-30')).toBe(true);
    });

    it('returns false when inactive or before start_date', () => {
      const inactive = buildSchedule({ is_active: false });
      const future = buildSchedule({ start_date: '2026-12-25' });

      expect(isScheduleApplicableOnDate(inactive, '2026-12-17')).toBe(false);
      expect(isScheduleApplicableOnDate(future, '2026-12-17')).toBe(false);
    });
  });

  describe('evaluateRoomTodayStatus single schedule', () => {
    it('returns due before and during an incomplete window', () => {
      const schedule = buildSchedule({
        window_start: '09:00:00',
        window_end: '10:00:00',
      });

      const beforeWindow = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [],
        now: new Date('2026-12-17T08:30:00.000Z'),
        timeZone: 'UTC',
      });
      expect(beforeWindow.todayStatus).toBe('due');
      expect(beforeWindow.schedules[0]?.today_status).toBe('due');

      const insideWindow = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [],
        now: new Date('2026-12-17T09:45:00.000Z'),
        timeZone: 'UTC',
      });
      expect(insideWindow.todayStatus).toBe('due');
    });

    it('returns completed when a valid scan exists today', () => {
      const schedule = buildSchedule({
        window_start: '09:00:00',
        window_end: '10:00:00',
      });

      const result = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [buildScan('2026-12-17T09:20:00.000Z')],
        now: new Date('2026-12-17T12:00:00.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('completed');
      expect(result.schedules[0]?.today_status).toBe('completed');
    });

    it('returns overdue when window has passed without a scan', () => {
      const schedule = buildSchedule({
        window_start: '09:00:00',
        window_end: '10:00:00',
      });

      const result = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [buildScan('2026-12-16T09:20:00.000Z')], // yesterday's scan ignored
        now: new Date('2026-12-17T10:00:01.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('overdue');
      expect(result.schedules[0]?.today_status).toBe('overdue');
    });

    it('returns not_due when schedule does not apply today', () => {
      const weekendSchedule = buildSchedule({
        frequency: 'weekends',
        window_start: '09:00:00',
        window_end: '10:00:00',
      });

      // 2026-12-17 is Thursday
      const result = evaluateRoomTodayStatus({
        schedules: [weekendSchedule],
        scans: [],
        now: new Date('2026-12-17T12:00:00.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('not_due');
      expect(result.schedules[0]?.today_status).toBe('not_due');
    });
  });

  describe('multiple schedules for the same room', () => {
    const morning = buildSchedule({
      id: '20000000-0000-4000-8000-000000000010',
      window_start: '09:00:00',
      window_end: '10:00:00',
    });
    const afternoon = buildSchedule({
      id: '20000000-0000-4000-8000-000000000011',
      window_start: '15:00:00',
      window_end: '16:00:00',
    });

    it('marks morning completed and afternoon due when only morning scan exists', () => {
      const result = evaluateRoomTodayStatus({
        schedules: [morning, afternoon],
        scans: [buildScan('2026-12-17T09:15:00.000Z')],
        now: new Date('2026-12-17T13:00:00.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('due');
      expect(result.schedules.map((s) => s.today_status)).toEqual([
        'completed',
        'due',
      ]);
    });

    it('marks room overdue when morning missed even if afternoon is still due', () => {
      const result = evaluateRoomTodayStatus({
        schedules: [morning, afternoon],
        scans: [],
        now: new Date('2026-12-17T13:00:00.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('overdue');
      expect(result.schedules.map((s) => s.today_status)).toEqual([
        'overdue',
        'due',
      ]);
    });

    it('marks room completed only when both morning and afternoon windows are scanned', () => {
      const result = evaluateRoomTodayStatus({
        schedules: [morning, afternoon],
        scans: [
          buildScan('2026-12-17T09:15:00.000Z', '30000000-0000-4000-8000-000000000001'),
          buildScan('2026-12-17T15:30:00.000Z', '30000000-0000-4000-8000-000000000002'),
        ],
        now: new Date('2026-12-17T17:00:00.000Z'),
        timeZone: 'UTC',
      });

      expect(result.todayStatus).toBe('completed');
      expect(result.schedules.map((s) => s.today_status)).toEqual([
        'completed',
        'completed',
      ]);
    });
  });

  describe('timezone and date boundary handling', () => {
    it('evaluates local day and window boundaries accurately in Africa/Cairo (UTC+2)', () => {
      const schedule = buildSchedule({
        frequency: 'daily',
        window_start: '00:30:00',
        window_end: '01:30:00',
      });

      // 2026-12-16T22:45:00Z is 2026-12-17 00:45:00 in Africa/Cairo (UTC+2)
      const now = new Date('2026-12-16T22:45:00.000Z');
      const bounds = getLocalDayUtcBounds(now, 'Africa/Cairo');
      expect(bounds.dateKey).toBe('2026-12-17');
      expect(bounds.startIso).toBe('2026-12-16T22:00:00.000Z');
      expect(bounds.endIso).toBe('2026-12-17T22:00:00.000Z');

      const completed = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [buildScan('2026-12-16T22:40:00.000Z')], // 00:40 Cairo time on Dec 17
        now,
        timeZone: 'Africa/Cairo',
      });
      expect(completed.todayStatus).toBe('completed');

      // 2026-12-16T21:50:00Z is 23:50 Cairo time on Dec 16 (previous local day)
      const due = evaluateRoomTodayStatus({
        schedules: [schedule],
        scans: [buildScan('2026-12-16T21:50:00.000Z')],
        now,
        timeZone: 'Africa/Cairo',
      });
      expect(due.todayStatus).toBe('due');
    });

    it('detects schedule overlap and frequency coincidence accurately', () => {
      expect(doTimeWindowsOverlap('08:00:00', '09:00:00', '08:30:00', '09:30:00')).toBe(true);
      expect(doTimeWindowsOverlap('08:00:00', '09:00:00', '09:00:00', '10:00:00')).toBe(false);

      expect(
        canFrequenciesCoincide(
          { frequency: 'weekdays', start_date: '2026-12-01' },
          { frequency: 'weekends', start_date: '2026-12-01' },
        ),
      ).toBe(false);

      expect(
        canFrequenciesCoincide(
          { frequency: 'daily', start_date: '2026-12-01' },
          { frequency: 'weekdays', start_date: '2026-12-01' },
        ),
      ).toBe(true);
    });
  });
});
