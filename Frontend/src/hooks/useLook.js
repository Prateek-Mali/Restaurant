import { useSyncExternalStore } from 'react';
import { getLook, subscribeLook } from '../utils/theme';

// true when the New look (the TMC final design) is on. Parts draw the design then; else their old look.
export const useIsNew = () => useSyncExternalStore(subscribeLook, getLook) === 'new';
