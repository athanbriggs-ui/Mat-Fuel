import { describe, expect, it } from 'vitest';
import { readRoute } from './route';

describe('screens from the #hash', () => {
  it('reads every screen, and anything else is Today', () => {
    expect(readRoute('')).toEqual({ tab: 'today' });
    expect(readRoute('#nope')).toEqual({ tab: 'today' });
    expect(readRoute('#food')).toEqual({ tab: 'food' });
    expect(readRoute('#meals')).toEqual({ tab: 'meals', sub: 'ideas' });
    expect(readRoute('#meals/pantry')).toEqual({ tab: 'meals', sub: 'pantry' });
    expect(readRoute('#schedule/week')).toEqual({ tab: 'schedule', sub: 'week' });
    expect(readRoute('#schedule/event/t%3A2026-12-09')).toEqual({ tab: 'schedule', sub: 'event', id: 't:2026-12-09' });
    expect(readRoute('#schedule/event')).toEqual({ tab: 'schedule', sub: 'main' });
    expect(readRoute('#me/food')).toEqual({ tab: 'me', sub: 'page', page: 'food' });
    expect(readRoute('#me/targets/ps-lean')).toEqual({ tab: 'me', sub: 'page', page: 'targets', focus: 'ps-lean' });
    expect(readRoute('#me/nope')).toEqual({ tab: 'me', sub: 'main' });
    // old links from the one long settings form still land on the right page
    expect(readRoute('#me/plan/ps-food')).toEqual({ tab: 'me', sub: 'page', page: 'food' });
    expect(readRoute('#me/plan/ps-weight')).toEqual({ tab: 'me', sub: 'page', page: 'goals' });
    expect(readRoute('#me/plan/ps-lean')).toEqual({ tab: 'me', sub: 'page', page: 'targets', focus: 'ps-lean' });
    expect(readRoute('#me/plan/ps-share')).toEqual({ tab: 'me', sub: 'page', page: 'team' });
    expect(readRoute('#me/plan')).toEqual({ tab: 'me', sub: 'main' });
    expect(readRoute('#me/weight')).toEqual({ tab: 'me', sub: 'weight' });
    expect(readRoute('#coach')).toEqual({ tab: 'coach' });
  });
});
