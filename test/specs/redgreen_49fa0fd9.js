const util = require('util');
const express = require('express');
const supertest = require('supertest');
const got = require('got');
const {
    serial: test
} = require('ava');
const verifone = require('../../lib/payments/verifone');

// The Verifone gateway is not enabled in the default settings, so the running
// app does not mount this route. The real router is mounted here instead, with
// the gateway HTTP calls and the database replaced by in-process fakes.

const forgedLine = '[redgreen_49fa0fd9] Payment approved for order 1234';

test('[Security] Gateway response data must not forge new log lines', async t => {
    // A gateway (or man in the middle, as TLS verification is off) replies
    // with a JSON string containing line breaks
    const checkoutBody = JSON.stringify(`x\r\n${forgedLine}`);
    const transactionBody = JSON.stringify({ status: 'SALE DECLINED' });

    let gatewayCalls = 0;
    const originalGet = got.get;
    got.get = async (url) => {
        gatewayCalls++;
        return { body: url.includes('/checkout-service/') ? checkoutBody : transactionBody };
    };

    const app = express();
    app.config = {};
    app.db = {
        transactions: {
            // Stop the request after the log statement under test
            insertOne: async () => { throw new Error('stop after logging'); }
        }
    };
    app.use((req, res, next) => {
        req.session = { verifoneCheckout: 'test-checkout-id' };
        next();
    });
    app.use('/verifone', verifone);

    // Record exactly what the console would write
    const written = [];
    const methods = ['log', 'info', 'warn', 'error'];
    const originals = methods.map((method) => console[method]);
    methods.forEach((method) => {
        console[method] = (...args) => { written.push(util.format(...args)); };
    });

    let res;
    try{
        res = await supertest(app).get('/verifone/checkout_return');
    }finally{
        methods.forEach((method, i) => { console[method] = originals[i]; });
        got.get = originalGet;
    }

    // Guard against passing only because the handler was never exercised
    t.true(gatewayCalls > 0, 'The gateway fake was not called');
    t.is(res.status, 302);

    const forged = written
        .join('\n')
        .split(/\r\n|\r|\n/)
        .filter((line) => line.startsWith(forgedLine));

    t.deepEqual(forged, [], 'Log injection: gateway data started a new log line');
});
