/**
 * S23 (QA, 2 Dec): the address follows the page. A signed-in portal's page is `#home/<page>` (Home itself stays
 * `#home`), and a page with tabs adds the tab: `#home/setup/notices`. So a link opens the page it names, and the
 * browser's back and forward buttons move between pages and tabs. A line's own link (`#line/<ID>`) is left alone:
 * while a line's window is open the address is that line's, and closing it goes back to the page's address.
 *
 * Pages are named by their menu key; a few keys read better in an address under another name (PAGE_SLUG). Only an
 * address of the signed-in portal (`#home…` or `#line/…`) is ever changed: sign-in, registration and review links stay
 * as they are. A role switch (Prototype › Role) opens the new role on its Home, as before.
 */
import { useEffect, useRef } from 'react';
import { isLineToken, setLineBase } from '../finance/commission/lineLink';

const HOME = 'home';
/** Menu keys that read better under another name in an address. */
const PAGE_SLUG: Record<string, string> = { work: 'mywork', lines: 'commission-lines', commlines: 'commission-lines', commsetup: 'setup' };
const slugOf = (page: string) => PAGE_SLUG[page] ?? page;
/** The page of a portal's pages an address names: its own key first, then the name it's shown under. */
const pageOfSlug = (slug: string, pages: readonly string[]) => (pages.includes(slug) ? slug : pages.find((p) => slugOf(p) === slug));

/** The hash without `#`, decoded. */
const raw = () => {
  try {
    return decodeURIComponent(window.location.hash.replace(/^#/, ''));
  } catch {
    return '';
  }
};
/** A token of the signed-in portal: `home`, `home/<page>[/<tab>]` or a line link. */
export const isHomeToken = (k: string) => k === HOME || k.startsWith(`${HOME}/`) || isLineToken(k);
/** The page and tab an address names, of a portal's pages (`#home` is Home; a line link names none; `page` is
 *  undefined when the portal has no such page). */
export function pageInHash(pages: readonly string[], k = raw()): { page: string | undefined; sub?: string } | null {
  if (k === HOME) return { page: HOME };
  if (!k.startsWith(`${HOME}/`)) return null;
  const [slug, sub] = k.slice(HOME.length + 1).split('/');
  return slug ? { page: pageOfSlug(slug, pages), sub: sub || undefined } : { page: HOME };
}

// the page on screen, its tab, and the role showing it (one portal at a time in a window)
const state: { page: string; subs: Record<string, string | undefined>; role: string | null; seen: string | null } = { page: HOME, subs: {}, role: null, seen: null };
/** The role the window shows (App sets it as it renders, before the role's portal opens). */
export const notePageRole = (role: string) => {
  state.role = role;
};
const tokenOf = () => {
  // a tab the page hasn't reported yet (it opens after the page's animation) is kept from the address
  const inBar = pageInHash([state.page]);
  const sub = state.subs[state.page] ?? (inBar?.page === state.page ? inBar.sub : undefined);
  return state.page === HOME && !sub ? HOME : `${HOME}/${slugOf(state.page)}${sub ? `/${sub}` : ''}`;
};
// closing a line's window goes back to the page's own address
setLineBase(() => `#${tokenOf()}`);

/** Puts the page's address in the bar: a new history entry (`push`) or in place. Never over a line's link. */
function write(push: boolean) {
  const cur = raw();
  if (!isHomeToken(cur) || isLineToken(cur)) return;
  const next = tokenOf();
  if (cur === next) return;
  try {
    if (push) window.history.pushState(null, '', `#${next}`);
    else window.history.replaceState(null, '', `#${next}`);
  } catch {
    /* the address can't change here (a sandboxed preview): the page still changes */
  }
}

/**
 * A portal's page in the address. `page`: the page on screen; `pages`: the ones it has; `go`: opens one (as its menu
 * does). A portal opens the page its address names, except just after a role switch.
 */
export function usePageLink(page: string, pages: readonly string[], go: (page: string) => void) {
  const goRef = useRef(go);
  goRef.current = go;
  const first = useRef(true);
  useEffect(() => {
    const switched = state.seen !== null && state.seen !== state.role;
    state.seen = state.role;
    const want = pageInHash(pages);
    if (!switched && want?.page && want.page !== page) {
      state.page = want.page;
      state.subs = { [want.page]: want.sub };
      goRef.current(want.page);
      return;
    }
    state.page = page;
    // a role switch, or a page this role doesn't have: its Home (or the page it opened on), in place
    if (switched || (want && !want.page)) write(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const was = state.page;
    state.page = page;
    // a page opens on its first tab: tabs remembered from an earlier visit are forgotten
    if (was !== page) state.subs = {};
    write(was !== page);
  }, [page]);
  // back and forward, and a link pasted into the bar
  useEffect(() => {
    const on = () => {
      const want = pageInHash(pages);
      if (want?.page && want.page !== state.page) {
        state.page = want.page;
        state.subs = { [want.page]: want.sub };
        goRef.current(want.page);
      }
    };
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, [pages]);
}

/**
 * A page's tab in the address (`#home/setup/notices`). `page`: the page it's on; `tab` and `setTab`: the tab;
 * `tabs`: the ones it has. Returns the tab the address names when the page opens, to start on.
 */
export function useTabLink(page: string, tab: string, tabs: readonly string[], setTab: (t: string) => void) {
  const setRef = useRef(setTab);
  setRef.current = setTab;
  useEffect(() => {
    if (!page) return;
    state.subs[page] = tab;
    // another tab of the page on screen is a new history entry; the page's first tab fills in its address in place
    const inBar = pageInHash([page]);
    write(state.page === page && inBar?.page === page && !!inBar.sub && inBar.sub !== tab);
  }, [page, tab]);
  useEffect(() => {
    if (!page) return;
    const on = () => {
      const want = pageInHash([page]);
      if (want?.page === page && want.sub && tabs.includes(want.sub)) setRef.current(want.sub);
    };
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, [page, tabs]);
}
/** The tab the address names for a page, if any (to start the page on). */
export function tabInHash(page: string, tabs: readonly string[]): string | undefined {
  const want = pageInHash([page]);
  return want?.page === page && want.sub && tabs.includes(want.sub) ? want.sub : undefined;
}
