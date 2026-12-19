const { format } = require('util');
const {
    serial: test
} = require('ava');
const express = require('express');
const supertest = require('supertest');
const blockonomics = require('../../lib/payments/blockonomics');

// Blockonomics is not an enabled gateway in config/settings.json, so the running
// app does not mount this router. Mount it here with a database stub that finds
// no order, which leads to the "Order not found" log line.
const app = express();
app.db = { orders: { findOne: async () => null } };
app.config = {};
app.use('/blockonomics', blockonomics);

test('[Security] Blockonomics callback must not let the address forge log lines', async t => {
    const forged = 'Payment confirmed blockonomics forged-entry';
    const address = `unknown\r\n${forged}`;

    // Capture what the route writes with console.info
    const logged = [];
    const originalInfo = console.info;
    console.info = (...args) => logged.push(format(...args));

    let res;
    try{
        res = await supertest(app)
            .get('/blockonomics/checkout_return')
            .query({ status: 2, addr: address });
    }finally{
        console.info = originalInfo;
    }

    // Guard against passing only because the route was never reached
    t.is(res.status, 200);
    t.is(res.body.err, 'Order not found');

    const lines = logged.join('\n').split(/\r\n|\r|\n/);
    t.false(
        lines.some(line => line.startsWith(forged)),
        `Log injection: request input started a new log line: ${JSON.stringify(logged)}`
    );
});
