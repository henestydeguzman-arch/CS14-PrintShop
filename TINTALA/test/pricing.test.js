import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrice, summarizeSales } from '../src/services/pricing.js';

describe('calculatePrice', () => {
  test('computes black and white A4 printing', () => {
    assert.equal(calculatePrice({paperSize:'A4',colorType:'black_white',pages:10,copies:2,binding:'none'}).total,40);
  });
  test('rejects negative page count', () => {
    assert.throws(() => calculatePrice({paperSize:'A4',colorType:'black_white',pages:-1,copies:1}), /Pages/);
  });
  test('accepts maximum supported page count', () => {
    assert.equal(calculatePrice({paperSize:'A4',colorType:'black_white',pages:1000,copies:1}).total,2000);
  });
  test('includes binding per copy', () => {
    assert.equal(calculatePrice({paperSize:'A4',colorType:'black_white',pages:1,copies:2,binding:'spiral'}).total,54);
  });
});
test('summarizes sales and statuses', () => {
  assert.deepEqual(summarizeSales([{total_price:10,status:'Ready'},{total_price:20,status:'Pending'}]),{orders:2,sales:30,statuses:{Ready:1,Pending:1}});
});


// ==========================================
// ADDITIONAL PRICING REGRESSION TESTS
// ==========================================

describe('Pricing validation and boundaries', () => {

  const validOrder = {
    paperSize: 'A4',
    colorType: 'black_white',
    pages: 1,
    copies: 1,
    binding: 'none'
  };

  test('rejects inherited paper size properties', () => {
    assert.throws(
      () => calculatePrice({
        ...validOrder,
        paperSize: 'constructor'
      }),
      /valid paper size/i
    );
  });

  test('rejects inherited print type properties', () => {
    assert.throws(
      () => calculatePrice({
        ...validOrder,
        colorType: 'toString'
      }),
      /valid print type/i
    );
  });

  test('rejects inherited binding properties', () => {
    assert.throws(
      () => calculatePrice({
        ...validOrder,
        binding: '__proto__'
      }),
      /valid binding option/i
    );
  });

  test('accepts minimum pages and copies', () => {
    assert.equal(
      calculatePrice(validOrder).total,
      2
    );
  });

  test('accepts maximum supported copies', () => {
    assert.equal(
      calculatePrice({
        ...validOrder,
        copies: 500
      }).total,
      1000
    );
  });

  test('calculates maximum supported order', () => {
    assert.equal(
      calculatePrice({
        paperSize: 'A3',
        colorType: 'colored',
        pages: 1000,
        copies: 500,
        binding: 'hardbind'
      }).total,
      10040000
    );
  });

});

describe('Sales summary boundaries', () => {

  test('returns zero totals for empty records', () => {
    assert.deepEqual(
      summarizeSales([]),
      {
        orders: 0,
        sales: 0,
        statuses: {}
      }
    );
  });

  test('counts repeated order statuses correctly', () => {
    assert.deepEqual(
      summarizeSales([
        { total_price: 100, status: 'Ready' },
        { total_price: 200, status: 'Ready' },
        { total_price: 50, status: 'Pending' }
      ]),
      {
        orders: 3,
        sales: 350,
        statuses: {
          Ready: 2,
          Pending: 1
        }
      }
    );
  });

});
