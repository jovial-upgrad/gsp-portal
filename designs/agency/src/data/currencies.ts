/**
 * The world's currencies (ISO 4217), as the browser's own Intl data has them: code and English name. Admin › Currency
 * Exchange's Add currency picks from these, so a code or a name can't be mistyped (Jovial, 15 Dec 09:40).
 */
export type Currency = { code: string; name: string };
let all: Currency[] | null = null;
export function worldCurrencies(): Currency[] {
  if (all) return all;
  const sv = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  const codes: string[] = typeof sv === 'function' ? sv('currency') : [];
  const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'currency' }) : null;
  all = codes.map((code) => ({ code, name: names?.of(code) ?? code })).filter((c) => c.name && c.name !== c.code);
  return all;
}
export const currencyName = (code: string) => worldCurrencies().find((c) => c.code === code)?.name ?? '';
