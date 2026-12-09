import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p });

export const IconHome = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none"><path d="M12 3.2 2.6 10.6a.9.9 0 0 0 1.1 1.4l.8-.6V19a2 2 0 0 0 2 2h3.3v-5.3c0-.6.4-1 1-1h2.4c.6 0 1 .4 1 1V21h3.3a2 2 0 0 0 2-2v-7.6l.8.6a.9.9 0 0 0 1.1-1.4L12 3.2Z" /></svg>
);
export const IconList = (p: P) => (
  <svg {...base(p)} strokeWidth={2.2}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none" /><circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none" /></svg>
);
export const IconChart = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none"><path d="M11 2.05V11a1 1 0 0 0 1 1h8.95A9.5 9.5 0 1 1 11 2.05Z" opacity=".9" /><path d="M13 2.05A9.5 9.5 0 0 1 21.95 10H13V2.05Z" /></svg>
);
export const IconVault = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path fillRule="evenodd" d="M5.5 3h13A3 3 0 0 1 21.5 6v10.5a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM11 6.6a4.65 4.65 0 1 0 0 9.3 4.65 4.65 0 0 0 0-9.3Zm7.2 1.4a.8.8 0 0 0-.8.8v4.9a.8.8 0 0 0 1.6 0V8.8a.8.8 0 0 0-.8-.8Z" />
    <path fillRule="evenodd" d="M11 8.15a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2Zm0 2.05a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1Z" />
    <rect x="5" y="19.2" width="3.2" height="2" rx=".9" />
    <rect x="15.8" y="19.2" width="3.2" height="2" rx=".9" />
  </svg>
);
export const IconGear = (p: P) => (
  <svg {...base(p)} fill="currentColor" stroke="none"><path fillRule="evenodd" d="M10.3 2.4c.2-.8 3.2-.8 3.4 0l.4 1.8c.6.2 1.2.5 1.7.9l1.8-.6c.8-.3 2.3 2.3 1.7 2.9l-1.4 1.3a7.8 7.8 0 0 1 0 2l1.4 1.3c.6.6-.9 3.2-1.7 2.9l-1.8-.6c-.5.4-1.1.7-1.7.9l-.4 1.8c-.2.8-3.2.8-3.4 0l-.4-1.8a7 7 0 0 1-1.7-.9l-1.8.6c-.8.3-2.3-2.3-1.7-2.9l1.4-1.3a7.8 7.8 0 0 1 0-2L4.6 7.4c-.6-.6.9-3.2 1.7-2.9l1.8.6c.5-.4 1.1-.7 1.7-.9l.5-1.8ZM12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" transform="translate(0 1)" /></svg>
);
export const IconPlus = (p: P) => (<svg {...base(p)} strokeWidth={2.6}><path d="M12 5v14M5 12h14" /></svg>);
export const IconBack = (p: P) => (<svg {...base(p)} strokeWidth={2.6} viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" /></svg>);
export const IconChevron = (p: P) => (<svg {...base(p)} strokeWidth={2.4} viewBox="0 0 8 13"><path d="m1.5 1.5 5 5-5 5" /></svg>);
export const IconChevronLeft = (p: P) => (<svg {...base(p)} strokeWidth={2.4}><path d="m15 5-7 7 7 7" /></svg>);
export const IconChevronRight = (p: P) => (<svg {...base(p)} strokeWidth={2.4}><path d="m9 5 7 7-7 7" /></svg>);
export const IconSearch = (p: P) => (<svg {...base(p)} strokeWidth={2.4}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>);
export const IconFilter = (p: P) => (<svg {...base(p)}><path d="M3 6h18M6.5 12h11M10 18h4" /></svg>);
export const IconCalendar = (p: P) => (<svg {...base(p)}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
export const IconX = (p: P) => (<svg {...base(p)} strokeWidth={3}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const IconBackspace = (p: P) => (<svg {...base(p)} strokeWidth={1.8}><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7 6-7Z" /><path d="m12 9.5 5 5M17 9.5l-5 5" /></svg>);
export const IconCheck = (p: P) => (<svg {...base(p)} strokeWidth={2.6}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
export const IconArrowRight = (p: P) => (<svg {...base(p)} strokeWidth={2.2}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const IconGrip = (p: P) => (<svg {...base(p)}><path d="M4 8h16M4 12h16M4 16h16" /></svg>);
export const IconNote = (p: P) => (<svg {...base(p)}><path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z" /></svg>);
export const IconCard = (p: P) => (<svg {...base(p)}><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="M2.5 10h19" /></svg>);
export const IconTarget = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>);
export const IconPeople = (p: P) => (<svg {...base(p)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-3.6 3.2-6 6.5-6s6 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.4c1.7.9 2.8 2.9 3 5.6" /></svg>);
export const IconTrash = (p: P) => (<svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>);
