/** Shared by the directory and autocomplete, without importing the area index. */
export function normalizeArea(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/[_-]+/g, ' ')
    .replace(/(^|\s)(?:सेक्टर|sec\.?|sector)(?=\d)/g, '$1sector ')
    .replace(/(^|\s)सेक्टर(?=\s|$)/g, '$1sector')
    .replace(/\bsec\.?(?=\s|$)/g, 'sector')
    .replace(/\s+/g, ' ')
    .trim();
}
