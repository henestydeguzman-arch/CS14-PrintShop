
const PAPER_RATES = Object.freeze({
  A4: 2,
  A3: 4,
  Letter: 2,
  Legal: 3
});

const COLOR_MULTIPLIER = Object.freeze({
  black_white: 1,
  colored: 5
});

const BINDING_RATES = Object.freeze({
  none: 0,
  softbind: 35,
  hardbind: 80,
  spiral: 25
});

// ==========================================
// TINTALA — PRICING CALCULATION
// ==========================================

export function calculatePrice({
  paperSize,
  colorType,
  pages,
  copies,
  binding = 'none'
}) {

  // Validate paper size.
  if (
    typeof paperSize !== 'string' ||
    !Object.hasOwn(PAPER_RATES, paperSize)
  ) {
    throw new Error('Choose a valid paper size.');
  }

  // Validate print type.
  if (
    typeof colorType !== 'string' ||
    !Object.hasOwn(COLOR_MULTIPLIER, colorType)
  ) {
    throw new Error('Choose a valid print type.');
  }

  // Validate page count.
  const pageCount = Number(pages);

  if (
    !Number.isInteger(pageCount) ||
    pageCount < 1 ||
    pageCount > 1000
  ) {
    throw new Error(
      'Pages must be between 1 and 1000.'
    );
  }

  // Validate copy count.
  const copyCount = Number(copies);

  if (
    !Number.isInteger(copyCount) ||
    copyCount < 1 ||
    copyCount > 500
  ) {
    throw new Error(
      'Copies must be between 1 and 500.'
    );
  }

  // Validate binding option.
  if (
    typeof binding !== 'string' ||
    !Object.hasOwn(BINDING_RATES, binding)
  ) {
    throw new Error(
      'Choose a valid binding option.'
    );
  }

  // Calculate printing and binding costs.
  const unitPrice =
    PAPER_RATES[paperSize] *
    COLOR_MULTIPLIER[colorType];

  const printing =
    unitPrice * pageCount * copyCount;

  const bindingCost =
    BINDING_RATES[binding] * copyCount;

  const total = Number(
    (printing + bindingCost).toFixed(2)
  );

  return {
    unitPrice,
    printing,
    bindingCost,
    total
  };

}

// ==========================================
// TINTALA — SALES SUMMARY
// ==========================================

export function summarizeSales(rows) {

  return rows.reduce((summary, row) => {

    summary.orders += 1;

    summary.sales += Number(
      row.total_price || 0
    );

    summary.statuses[row.status] =
      (summary.statuses[row.status] || 0) + 1;

    return summary;

  }, {
    orders: 0,
    sales: 0,
    statuses: {}
  });

}
