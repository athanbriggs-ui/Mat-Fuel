// Which screen is open, from the page's #hash, so the phone's back button works and a screen can be linked to.
export type Tab = 'today' | 'food' | 'meals' | 'schedule' | 'me';
export type Route =
  | { tab: 'today' }
  | { tab: 'food' }
  | { tab: 'meals'; sub: 'ideas' | 'mine' | 'pantry' }
  | { tab: 'schedule'; sub: 'main' | 'week' | 'event'; id?: string }
  | { tab: 'me'; sub: 'main' | 'weight' }
  | { tab: 'me'; sub: 'page'; page: MePage; focus?: string }
  | { tab: 'coach' };

/** Me's settings, one short page each (#me/<page>). */
export const ME_PAGES = ['goals', 'targets', 'practice', 'food', 'reminders', 'ai', 'team', 'look', 'reset'] as const;
export type MePage = typeof ME_PAGES[number];
// the old one-long-form links (#me/plan/<section>) still open the right page
const OLD_FOCUS: Record<string, MePage> = {
  'ps-weight': 'goals', 'ps-targets': 'targets', 'ps-lean': 'targets', 'ps-water': 'practice', 'ps-food': 'food',
  'ps-remind': 'reminders', 'ps-ai': 'ai', 'ps-share': 'team', 'ps-share-sec': 'team', 'ps-look': 'look', 'ps-reset': 'reset',
};

export function readRoute(hash: string): Route {
  const [a, b, c] = hash.replace(/^#\/?/, '').split('/').map(x => decodeURIComponent(x || ''));
  switch (a) {
    case 'coach': return { tab: 'coach' };
    case 'food': return { tab: 'food' };
    case 'meals': return { tab: 'meals', sub: b === 'mine' || b === 'pantry' ? b : 'ideas' };
    case 'schedule':
      if (b === 'week') return { tab: 'schedule', sub: 'week' };
      if (b === 'event' && c) return { tab: 'schedule', sub: 'event', id: c };
      return { tab: 'schedule', sub: 'main' };
    case 'me':
      if (b === 'weight') return { tab: 'me', sub: 'weight' };
      if (b === 'plan') {
        const page = OLD_FOCUS[c];
        if (!page) return { tab: 'me', sub: 'main' };
        return { tab: 'me', sub: 'page', page, ...(c === 'ps-lean' ? { focus: c } : {}) };
      }
      if ((ME_PAGES as readonly string[]).includes(b)) return { tab: 'me', sub: 'page', page: b as MePage, ...(c ? { focus: c } : {}) };
      return { tab: 'me', sub: 'main' };
    default: return { tab: 'today' };
  }
}

/** Opens a screen (a new history entry, so Back returns). */
export function go(hash: string) {
  if (location.hash !== hash) location.hash = hash;
}
/** Swaps the screen without a new history entry. */
export function swap(hash: string) {
  history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
