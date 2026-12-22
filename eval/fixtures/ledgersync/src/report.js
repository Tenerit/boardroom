const money = (cents) =>
  (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function monthReport(entries, month) {
  let income = 0;
  let spent = 0;
  for (const e of entries) {
    if (!e.day.startsWith(`${month}-`)) continue;
    if (e.cents >= 0) income += e.cents;
    else spent -= e.cents;
  }
  return { income, spent, net: income - spent };
}

export function formatReport(month, { income, spent, net }) {
  return `${month}   in ${money(income)}   out ${money(spent)}   net ${money(net)}`;
}
