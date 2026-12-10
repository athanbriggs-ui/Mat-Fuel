// The five tabs, with the + button for logging food after Meals.
import type { Tab } from '../lib/route';
import { Apple, Bowl, Calendar, Person, Plus, Sun } from './Icons';

const TABS: { id: Tab; href: string; label: string; Icon: typeof Sun }[] = [
  { id: 'today', href: '#today', label: 'Today', Icon: Sun },
  { id: 'food', href: '#food', label: 'Food', Icon: Apple },
  { id: 'meals', href: '#meals', label: 'Meals', Icon: Bowl },
  { id: 'schedule', href: '#schedule', label: 'Schedule', Icon: Calendar },
  { id: 'me', href: '#me', label: 'Me', Icon: Person },
];

export function TabBar({ tab, onLog }: { tab: Tab; onLog: () => void }) {
  const link = (t: (typeof TABS)[number]) => (
    <a key={t.id} href={t.href} className="tb" aria-current={tab === t.id ? 'page' : undefined}>
      <span className="tb-i"><t.Icon /></span>{t.label}
    </a>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      <div className="tabbar-in">
        {TABS.slice(0, 3).map(link)}
        <button type="button" className="fab" aria-label="Log food" onClick={onLog}><Plus /></button>
        {TABS.slice(3).map(link)}
      </div>
    </nav>
  );
}
