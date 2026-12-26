// Of every ₹100 of sales: where it went. The profit is the main profit number of the Reports page, so both always agree.
// costs: null, or what useExpenses gives: then salary, monthly costs, expenses and food wasted are taken off too.
// Gives [{ key, amount, share }], all shares together 100. On a loss "profit" is below zero and the costs are above 100.
export function per100({ sales, gst, rawCost, profit }, costs) {
  if (!(sales > 0)) return [];
  const monthly = costs ? Object.values(costs.fixed).reduce((s, n) => s + n, 0) : 0;
  const parts = [
    ['raw', rawCost], ['gst', gst],
    ...(costs ? [['salary', costs.salary], ['monthly', monthly], ['expenses', costs.total - costs.salary - monthly - costs.wasted], ['wasted', costs.wasted]] : []),
  ].filter(([key, amount]) => amount > 0.005 || key === 'raw' || key === 'gst').map(([key, amount]) => ({ key, amount, exact: (amount / sales) * 100 }));
  const left = profit - (costs ? costs.total : 0);
  const share = Math.round((left / sales) * 100);
  // Rounded down, then the rupees that are missing go to the parts with the biggest rest.
  parts.forEach((p) => { p.share = Math.floor(p.exact); });
  let rest = 100 - share - parts.reduce((s, p) => s + p.share, 0);
  for (const p of [...parts].sort((a, b) => (b.exact - b.share) - (a.exact - a.share))) if (rest > 0) { p.share += 1; rest -= 1; }
  return [{ key: 'profit', amount: left, share }, ...parts.map(({ key, amount, share: s }) => ({ key, amount, share: s }))];
}
