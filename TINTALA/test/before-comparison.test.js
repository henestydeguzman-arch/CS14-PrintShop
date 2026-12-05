
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { calculatePrice } from '../ai-slop/src/services/pricing.js';

/* ==========================================
   TINTALA â€” ENGINEERED PRICING ASSESSMENT
========================================== */

const baseOrder = {
    paperSize: 'A4',
    colorType: 'black_white',
    pages: 10,
    copies: 2,
    binding: 'none'
};

describe('Original AI Pricing â€” Comparative Test Cases', () => {

    test('TC-01: Standard A4 black and white printing', () => {

        const result = calculatePrice(baseOrder);

        assert.equal(result.total, 40);

    });

    test('TC-02: A3 colored printing', () => {

        const result = calculatePrice({
            ...baseOrder,
            paperSize: 'A3',
            colorType: 'colored'
        });

        assert.equal(result.total, 400);

    });

    test('TC-03: Includes soft binding per copy', () => {

        const result = calculatePrice({
            ...baseOrder,
            binding: 'softbind'
        });

        assert.equal(result.total, 110);

    });

    test('TC-04: Rejects zero pages', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            pages: 0
        }), /Pages/);

    });

    test('TC-05: Rejects negative copies', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            copies: -2
        }), /Copies/);

    });

    test('TC-06: Rejects decimal page count', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            pages: 2.5
        }), /Pages/);

    });

    test('TC-07: Rejects invalid paper size', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            paperSize: 'INVALID'
        }), /paper size/);

    });

    test('TC-08: Rejects invalid binding option', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            binding: 'INVALID'
        }), /binding/);

    });

    test('TC-09: Rejects page count above 1000', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            pages: 1001
        }), /Pages/);

    });

    test('TC-10: Rejects copy count above 500', () => {

        assert.throws(() => calculatePrice({
            ...baseOrder,
            copies: 501
        }), /Copies/);

    });

});
