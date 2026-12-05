const PAPER_RATES = Object.freeze({ A4: 2, A3: 4, Letter: 2, Legal: 3 });
const COLOR_MULTIPLIER = Object.freeze({ black_white: 1, colored: 5 });
const BINDING_RATES = Object.freeze({ none: 0, softbind: 35, hardbind: 80, spiral: 25 });

export function calculatePrice({ paperSize, colorType, pages, copies, binding = 'none' }) {
  if (!(paperSize in PAPER_RATES)) throw new Error('Choose a valid paper size.');
  if (!(colorType in COLOR_MULTIPLIER)) throw new Error('Choose a valid print type.');
  if (!Number.isInteger(Number(pages)) || Number(pages) < 1 || Number(pages) > 1000) throw new Error('Pages must be between 1 and 1000.');
  if (!Number.isInteger(Number(copies)) || Number(copies) < 1 || Number(copies) > 500) throw new Error('Copies must be between 1 and 500.');
  if (!(binding in BINDING_RATES)) throw new Error('Choose a valid binding option.');
  const unitPrice = PAPER_RATES[paperSize] * COLOR_MULTIPLIER[colorType];
  const printing = unitPrice * Number(pages) * Number(copies);
  const bindingCost = BINDING_RATES[binding] * Number(copies);
  return { unitPrice, printing, bindingCost, total: Number((printing + bindingCost).toFixed(2)) };
}

export function summarizeSales(rows) {
  return rows.reduce((summary, row) => {
    summary.orders += 1;
    summary.sales += Number(row.total_price || 0);
    summary.statuses[row.status] = (summary.statuses[row.status] || 0) + 1;
    return summary;
  }, { orders: 0, sales: 0, statuses: {} });
}
