import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { useCanEdit } from '../../proto/commAccess';
import { ViewOnlyProvider } from '../../proto/viewOnly';
import { Lines } from './Lines';
import { whoIs } from './store';

/**
 * Jovial, 17 Dec (V29, V32): Commission lines for any GSP role Permission Roles gives it to (GSP · View Only by default):
 * the same page as Finance's, to look at where the role has View (no ticking, no actions, no uploads), to work where it
 * has View and Edit.
 */
export function CommLinesPage({ apps, students, setApps, me, email, say, onOpenApp }: { apps: Application[]; students: Student[]; setApps?: (fn: (l: Application[]) => Application[]) => void; me: string; email: string; say: (m: string) => void; onOpenApp?: (id: string) => void }) {
  const edit = useCanEdit('lines');
  return (
    <ViewOnlyProvider on={!edit}>
      <Lines apps={apps} students={students} setApps={edit ? setApps : undefined} who={whoIs(me, email)} say={say} onOpenApp={onOpenApp} />
    </ViewOnlyProvider>
  );
}
