const util = require('util');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');
const blockonomics = require('../../lib/payments/blockonomics');

// Text an attacker wants to appear as a log entry of its own
const forgedEntry = 'FORGED redgreen_69492878 Payment confirmed';
// No order has this address, so the request reaches the 'Order not found' log
const address = `redgreen_69492878_${process.pid}\r\n${forgedEntry}`;

test.before(async () => {
    await runBefore();
});

test('[Security] Blockonomics order not found log must not allow forged log lines', async t => {
    // The gateway is not enabled in the test settings, so mount the real router here
    const app = express();
    app.db = g.db;
    app.config = g.config;
    app.use('/blockonomics', blockonomics);

    // Capture what console.info would write, while still passing it through
    const logged = [];
    const originalInfo = console.info;
    console.info = (...args) => {
        logged.push(util.format(...args));
        originalInfo.apply(console, args);
    };

    let res;
    try{
        res = await supertest(app)
            .get('/blockonomics/checkout_return')
            .query({ status: 2, addr: address });
    }finally{
        console.info = originalInfo;
    }

    // Guard against passing only because the vulnerable branch was never reached
    t.is(res.status, 200);
    t.is(res.body.err, 'Order not found');

    const logLines = logged.join('\n').split(/[\r\n\u2028\u2029]+/);
    t.false(
        logLines.some(line => line.startsWith(forgedEntry)),
        'Log injection: request input started a new line in the log'
    );
});
