import { useEffect, useSyncExternalStore } from 'react';
import type { Application } from '../data/applications';
import type { Student } from '../data/students';
import type { Result, Tx } from '../finance/commission/engine';
import { itemNow, stagesOf, type Stage } from '../finance/commission/stage';
import { moveLineTo, reachableFor } from '../finance/commission/store';

/**
 * Stage + Status for a commission line (Jovial, 17 Dec: "Just like how Nesil's prototype has a stage-wise frame, we will
 * need one for Finance also"): GSP · Finance's line record registers its line here while it's open; the switcher beside
 * Role (ProtoPanel) lists the line's stages and statuses and moves it, by its records (finance/commission/stage.ts).
 */
export type OpenLine = { id: string; side: string; stages: Stage[]; now: string; reachable: () => Set<string>; move: (key: string) => void };
let current: OpenLine | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

/** The open commission line, or none (not on a line's record). */
export const useOpenLine = () => useSyncExternalStore(subscribe, () => current, () => null);

/** A line record registers its line while it's open; leaving it clears the switcher. */
export function useLineStage(t: Tx | undefined, res: Result, apps: Application[], students: Student[], by: string, say?: (m: string) => void, go?: (id: string) => void) {
  const now = t ? itemNow(t, res) : '';
  useEffect(() => {
    // a pop-up record stays mounted while closed: no line, no switcher
    if (!t) {
      if (current) (current = null), emit();
      return;
    }
    current = {
      id: t.id,
      side: t.side,
      stages: stagesOf(t),
      now,
      reachable: () => reachableFor(t.id, apps, students, by),
      move: (key) => {
        const r = moveLineTo(t.id, key, apps, students, by);
        if (!r) return say?.(`${t.id} can’t be put at that status by its records.`);
        say?.(r.show === t.id ? `${t.id} moved to ${r.label}.` : `${t.id}’s university line was clawed back: recovery line ${r.show} is ${r.label}.`);
        if (r.show !== t.id) go?.(r.show);
      },
    };
    emit();
  }, [t?.id, now, apps, students]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      current = null;
      emit();
    },
    [],
  );
}
