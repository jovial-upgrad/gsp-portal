/**
 * "View in Institution" (Nesil, 20 Nov; Jovial, 3 Dec): a GSP role's course dialog opens the course's record in
 * GSP · Institution, the team that keeps the catalogue, in a window of its own (the prototype opens that role there,
 * as Side by side's panes do). The course asked for is handed over once.
 */
export const OPEN_COURSE_KEY = 'gsp-open-course';
export function openInInstitution(courseId: string) {
  try {
    localStorage.setItem(OPEN_COURSE_KEY, courseId);
  } catch {
    /* storage unavailable: the role opens on its home */
  }
  window.open(`${window.location.href.split('#')[0]}#home`, 'gsp-pane-institution-partner');
}
/** GSP · Institution reads the course asked for once, and forgets it. */
export function takeOpenCourse(): string | null {
  try {
    const id = localStorage.getItem(OPEN_COURSE_KEY);
    if (id) localStorage.removeItem(OPEN_COURSE_KEY);
    return id;
  } catch {
    return null;
  }
}
