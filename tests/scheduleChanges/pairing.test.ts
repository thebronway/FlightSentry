import { describe, expect, it } from 'vitest';
import type { RouteItinerary } from '@/types';
import { isRetimed, nearbyOptions, pairScheduleChanges, toScheduleEntries } from '@/services/scheduleChanges';
import { listDec17, listDec27 } from './fixtures';

const entry = (list: ReturnType<typeof toScheduleEntries>, flightNumber: string) =>
  list.find((e) => e.flightNumber === flightNumber)!;

describe('toScheduleEntries', () => {
  it('keeps single flight numbers with their airports, times and price', () => {
    const entries = toScheduleEntries(listDec27);
    expect(entry(entries, '1215')).toEqual({
      airline: 'UA',
      flightNumber: '1215',
      origin: 'IAD',
      destination: 'SFO',
      departureTime: '2027-04-01 15:53',
      arrivalTime: '2027-04-01 18:58',
      stops: 0,
      price: 414,
    });
  });

  it('leaves out connections and keeps the cheapest fare of a flight', () => {
    const connection: RouteItinerary = {
      airline: 'UA',
      flightNumber: '500',
      origin: 'IAD',
      destination: 'SFO',
      price: 200,
      departureTime: '2027-04-01 07:00',
      stops: 1,
      legs: [
        { airline: 'UA', flightNumber: '500', origin: 'IAD', destination: 'DEN' },
        { airline: 'UA', flightNumber: '600', origin: 'DEN', destination: 'SFO' },
      ] as RouteItinerary['legs'],
    };
    const pricier = { ...listDec27[0], price: 500 };
    const entries = toScheduleEntries([connection, pricier, listDec27[0]]);
    expect(entries).toHaveLength(1);
    expect(entries[0].price).toBe(314);
  });
});

describe('pairScheduleChanges', () => {
  const before = toScheduleEntries(listDec17);
  const after = toScheduleEntries(listDec27);
  const pairs = pairScheduleChanges(before, after);

  it('pairs the renumbered flight with its closest new number', () => {
    expect(pairs.get('UA|IAD|SFO|1858')?.flightNumber).toBe('1215');
  });

  it('does not give the cancelled flight the same replacement', () => {
    expect(pairs.has('UA|IAD|SFO|2862')).toBe(true);
    expect(pairs.get('UA|IAD|SFO|2862')).toBeNull();
  });

  it('only reports flights that disappeared', () => {
    expect(Array.from(pairs.keys()).sort()).toEqual(['UA|IAD|SFO|1858', 'UA|IAD|SFO|2862']);
  });

  it('pairs a lone renumber up to 90 minutes away, and no further', () => {
    const without1858 = before.filter((e) => e.flightNumber !== '1858');
    expect(pairScheduleChanges(without1858, after).get('UA|IAD|SFO|2862')?.flightNumber).toBe('1215');
    expect(pairScheduleChanges(without1858, after, 60).get('UA|IAD|SFO|2862')).toBeNull();
  });

  it('never pairs across airlines or airports', () => {
    const asBefore = toScheduleEntries([{ ...listDec17[9], flightNumber: '5' }]);
    const asAfter = toScheduleEntries([listDec27[8]]); // UA 369, same airports and time window
    expect(pairScheduleChanges(asBefore, asAfter).get('AS|DCA|SFO|5')).toBeNull();
  });
});

describe('isRetimed and nearbyOptions', () => {
  const before = toScheduleEntries(listDec17);
  const after = toScheduleEntries(listDec27);

  it('detects a retime of the same flight', () => {
    expect(isRetimed(entry(before, '1815'), entry(after, '1815'))).toBe(true);
    expect(isRetimed(entry(before, '369'), entry(after, '369'))).toBe(false);
  });

  it('offers the same airline closest in departure time first', () => {
    const options = nearbyOptions(entry(before, '2862'), after);
    expect(options.map((o) => o.flightNumber)).toEqual(['1215', '1434', '1815', '1757', '1773']);
  });
});
