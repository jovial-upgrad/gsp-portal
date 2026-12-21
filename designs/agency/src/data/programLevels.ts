/**
 * Program levels in use, for Add an application's Program Level filter (21 Dec, Jovial: from Admin's level list, no
 * fixed list in the form): Admin › Catalogue › Program levels keeps them, and admin/data/cfg.ts registers itself here
 * when it loads. A module of its own, with no imports, like data/courseTags.ts.
 */
let source: () => string[] = () => [];
export const setProgramLevelSource = (fn: () => string[]) => {
  source = fn;
};
/** Admin's program levels in use, in Admin's order. */
export const programLevelList = (): string[] => source();
