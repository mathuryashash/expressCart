const util = require('util');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const blockonomics = require('../../lib/payments/blockonomics');

// app.js only mounts this router when the gateway is enabled in
// config/settings.json, so mount it here. A non-final payment uses no database.
const app = express();
app.use('/blockonomics', blockonomics);

test('[Security] A payment address must not be able to forge log lines', async t => {
    const methods = ['log', 'info', 'warn', 'error', 'debug'];
    const originals = methods.map(method => console[method]);
    const logged = [];
    methods.forEach(method => {
        console[method] = (...args) => logged.push(util.format(...args));
    });

    let res;
    try{
        res = await supertest(app)
            .get('/blockonomics/checkout_return')
            .query({ status: 1, addr: 'abc\r\nFORGED\nFORGED\rFORGED' });
    }finally{
        methods.forEach((method, index) => {
            console[method] = originals[index];
        });
    }

    // Guard against passing only because the route was never reached
    t.is(res.status, 200);
    t.is(res.body.err, 'Payment not final');

    t.deepEqual(
        logged.filter(line => /[\r\n]FORGED/.test(line)),
        [],
        'Log injection: line breaks from the addr parameter reached the log'
    );
});
