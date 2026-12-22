import { useSyncExternalStore } from 'react';
import { getLook, subscribeLook } from '../utils/theme';

// True when the TMC design is on (Ink or Chilli); Classic keeps the old screens.
export const useIsNew = () => useSyncExternalStore(subscribeLook, getLook) !== 'classic';
