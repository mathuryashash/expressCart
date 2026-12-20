const util = require('util');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const blockonomics = require('../../lib/payments/blockonomics');

// ESC E, vertical tab, form feed and NEL each move a terminal or log viewer to
// a new line without CR or LF. ESC [2K erases the line already on screen.
const forgedEntry = 'FORGED redgreen_639a065c Payment confirmed';
const address = `x\u001bE${forgedEntry}\u000b${forgedEntry}\u000c${forgedEntry}\u0085${forgedEntry}\u001b[2K`;

// C0 controls, DEL, C1 controls and the Unicode line separators
const isControl = (char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
};

test('[Security] Blockonomics payment not final log must not carry control characters', async t => {
    // A non-final status needs no database, so mount the real router on its own
    const app = express();
    app.use('/blockonomics', blockonomics);

    // Capture what console.info would write
    const logged = [];
    const originalInfo = console.info;
    console.info = (...args) => {
        logged.push(util.format(...args));
    };

    let res;
    try{
        res = await supertest(app)
            .get('/blockonomics/checkout_return')
            .query({ status: 0, addr: address });
    }finally{
        console.info = originalInfo;
    }

    // Guard against passing only because the logging branch was never reached
    t.is(res.status, 200);
    t.is(res.body.err, 'Payment not final');
    t.true(logged.some(line => line.includes('not final')));

    const controls = Array.from(logged.join('')).filter(isControl);
    t.deepEqual(
        controls,
        [],
        'Log injection: control characters from the request reached the log'
    );
});
