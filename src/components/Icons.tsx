import type { SVGProps } from 'react';
type P = SVGProps<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const Check = (p: P) => <svg {...base} strokeWidth={3} {...p}><path d="M5 12.5 10 17l9-10" /></svg>;
export const Recycle = (p: P) => <svg {...base} {...p}><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 20v-4h-4" /></svg>;
export const Left = (p: P) => <svg {...base} {...p}><path d="m15 5-7 7 7 7" /></svg>;
export const Right = (p: P) => <svg {...base} {...p}><path d="m9 5 7 7-7 7" /></svg>;
export const Person = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6" /></svg>;
export const Jar = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><path d="M8 3.5h8M7.5 6h9" /><path d="M7.5 6C5.8 7.4 5 9 5 11v7.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V11c0-2-.8-3.6-2.5-5" /><path d="M8.5 13h7" /></svg>;
export const Camera = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.8" r="3.4" /></svg>;
export const Barcode = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" /></svg>;
export const Sparkle = (p: P) => <svg {...base} strokeWidth={1.8} {...p}><path d="M12 3.5 13.8 9 19.5 11 13.8 13 12 18.5 10.2 13 4.5 11 10.2 9z" /><path d="M19 3v3M17.5 4.5h3" /></svg>;
export const Sun = (p: P) => <svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>;
export const Bowl = (p: P) => <svg {...base} {...p}><path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z" /><path d="M8.5 7.5c0-1.4 1-1.8 1-3.2M13 7.5c0-1.4 1-1.8 1-3.2" /></svg>;
export const Calendar = (p: P) => <svg {...base} {...p}><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>;
export const Plus = (p: P) => <svg {...base} strokeWidth={3} {...p}><path d="M12 5v14M5 12h14" /></svg>;
export const Search = (p: P) => <svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
export const Flame = (p: P) => <svg {...base} fill="var(--yellow)" stroke="var(--pop-ink)" {...p}><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.6 4-7.8.4 2 1.4 3.2 2.6 3.7.2-2.6 1.4-5 3.4-6.7-.1 2.5.9 4.4 2.3 6.2 1.3 1.6 2.2 3.1 2.2 4.8C20 18.4 16.4 21 12 21z" /></svg>;
export const Star = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><path d="m12 3.8 2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z" /></svg>;
export const Apple = (p: P) => <svg {...base} strokeWidth={1.9} {...p}><path d="M12 7.5c-1.6-1.2-4.6-1.4-6.1.8-1.9 2.8-.6 8 1.6 10.6 1.2 1.4 2.4 1.6 3.4 1 .7-.4 1.5-.4 2.2 0 1 .6 2.2.4 3.4-1 2.2-2.6 3.5-7.8 1.6-10.6-1.5-2.2-4.5-2-6.1-.8z" /><path d="M12 7.5c0-2 .8-3.4 2.6-4" /></svg>;
export const Scale = (p: P) => <svg {...base} {...p}><rect x="3.5" y="4" width="17" height="16" rx="3.5" /><path d="M8.5 9.5a5 5 0 0 1 7 0L12 12.5z" /></svg>;

/** The app mark: Munchmark's bitten circle, with a bolt for fuel. */
export function Mark({ className = 'mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <mask id="mf-bite" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
          <rect width="120" height="120" fill="#fff" />
          <circle cx="79.5" cy="11.8" r="14" fill="#000" /><circle cx="96.8" cy="23.2" r="14" fill="#000" /><circle cx="108.2" cy="40.5" r="14" fill="#000" />
        </mask>
      </defs>
      <circle cx="60" cy="60" r="50" fill="currentColor" mask="url(#mf-bite)" />
      <path className="mark-bolt" d="M64 26 38 66h19l-5 28 28-42H60z" />
    </svg>
  );
}
