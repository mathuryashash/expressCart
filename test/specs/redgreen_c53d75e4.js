const util = require('util');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const paywayRouter = require('../../lib/payments/payway');

// The running app only mounts the gateways listed in config/settings.json, and
// payway is not one of them, so mount the router under test on its own app.
// The code path under test returns before it needs a database.
const app = express();
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
    req.session = {};
    next();
});
app.use('/payway', paywayRouter);

const methods = ['log', 'info', 'warn', 'error', 'debug'];
const originals = {};
methods.forEach((method) => {
    originals[method] = console[method];
});

const restoreConsole = () => {
    methods.forEach((method) => {
        console[method] = originals[method];
    });
};

test.after.always(restoreConsole);

test('[Security] Checkout input must not be able to start a new log line', async t => {
    const forged = 'FORGED-LOG-ENTRY Payment approved for order 1234';
    // Long enough that util.inspect splits the string at its newlines
    const payload = `${'a'.repeat(150)}\r\n${forged}`;

    // Capture what would be written to the log, formatted as console does it
    const logged = [];
    methods.forEach((method) => {
        console[method] = (...args) => {
            logged.push(util.format(...args));
        };
    });

    let res;
    try{
        // No singleUseTokenId, which reaches the logging branch
        res = await supertest(app)
            .post('/payway/checkout_action')
            .type('form')
            .send({ note: payload });
    }finally{
        restoreConsole();
    }

    // Guard against passing only because the route was never reached
    t.is(res.status, 302);
    t.is(res.header.location, '/checkout/payment');

    const forgedLines = logged
        .join('\n')
        .split(/\r\n|\r|\n/)
        .filter(line => /^[\s'"`]*FORGED-LOG-ENTRY/.test(line));

    t.deepEqual(forgedLines, [], 'Log injection: request input started its own line in the log');
});
