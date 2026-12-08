/**
 * UI review X7 (8 Dec): one month word everywhere, "Sep". The browser's en-GB short month for September is "Sept", so
 * every date the portal formats with toLocale…String goes through here once, at start-up. A real build formats dates
 * with one helper (data/dates.ts `shortDate`); this keeps the prototype's many call sites in step meanwhile.
 */
const fix = (s: string) => s.replace(/\bSept\b/g, 'Sep');
const dateStr = Date.prototype.toLocaleDateString;
const str = Date.prototype.toLocaleString;
Date.prototype.toLocaleDateString = function (this: Date, ...a: Parameters<typeof dateStr>) {
  return fix(dateStr.apply(this, a));
};
Date.prototype.toLocaleString = function (this: Date, ...a: Parameters<typeof str>) {
  return fix(str.apply(this, a));
};
const desc = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format');
if (desc?.get) {
  const getFmt = desc.get;
  Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', {
    configurable: true,
    get(this: Intl.DateTimeFormat) {
      const bound = getFmt.call(this) as (d?: Date | number) => string;
      return (d?: Date | number) => fix(bound(d));
    },
  });
}
export {};
