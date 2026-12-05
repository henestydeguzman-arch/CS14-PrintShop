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
