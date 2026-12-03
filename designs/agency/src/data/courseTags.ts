/**
 * Course tags in use, for Find courses' filters and cards (3 Dec): Admin › Catalogue › Course tags keeps them, and
 * admin/data/cfg.ts registers itself here when it loads. A module of its own, with no imports, so Course search can
 * read the setting without loading Admin's whole configuration (and its records) at start-up.
 */
let source: () => string[] = () => [];
export const setCourseTagSource = (fn: () => string[]) => {
  source = fn;
};
/** Admin's Course tags in use, in Admin's order. */
export const courseTagList = (): string[] => source();
