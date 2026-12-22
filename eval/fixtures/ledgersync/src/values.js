// Bank values -> ledger values. Amounts are integer cents, dates are YYYY-MM-DD.

export function toCents(text) {
  const cleaned = text.replace(/[^0-9.-]/g, '');
  const value = Number(cleaned);
  if (cleaned === '' || Number.isNaN(value)) throw new Error(`unreadable amount "${text}"`);
  return Math.round(value * 100);
}

export function toDay(text, format) {
  const parts = text.split(/[^0-9]+/).map(Number);
  const order = format.split(/[^A-Z]+/);
  const part = (name) => parts[order.indexOf(name)];
  const date = new Date(part('YYYY'), part('MM') - 1, part('DD'));
  if (Number.isNaN(date.getTime())) throw new Error(`unreadable date "${text}"`);
  return date.toISOString().slice(0, 10);
}
