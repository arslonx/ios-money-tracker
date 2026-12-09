import { createContext, useContext } from 'react';
import type { Route, TabId } from '../screens/routes';

export interface NavApi {
  push: (route: Route) => void;
  pop: () => void;
  /** Number of screens above the tab's root (0 = root). */
  depth: number;
  switchTab: (tab: TabId) => void;
}

export const NavContext = createContext<NavApi>({ push: () => {}, pop: () => {}, depth: 0, switchTab: () => {} });
export const useNav = () => useContext(NavContext);
