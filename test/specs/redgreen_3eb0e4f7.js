const util = require('util');
const {
    serial: test
} = require('ava');
const express = require('express');
const supertest = require('supertest');
const axios = require('axios');
const authorizenet = require('../../lib/payments/authorizenet');

// The route is only mounted by app.js when the gateway is enabled in settings,
// so mount it on a local app. The declined path used here never touches the database.
const app = express();
app.use(express.json());
app.use((req, res, next) => {
    req.session = { totalCartAmount: 10 };
    next();
});
app.use('/authorizenet', authorizenet);

const originalPost = axios.post;
const originalLog = console.log;

test.after.always(() => {
    axios.post = originalPost;
    console.log = originalLog;
});

test('[Security] Authorize.net decline logging must not allow forged log lines', async t => {
    const forged = 'redgreen_3eb0e4f7 FORGED: payment approved for admin';
    let submitted;

    // Stand-in for the gateway: it reflects the submitted value into its text response,
    // which has no transactionResponse and so is treated as a decline
    axios.post = async (url, body) => {
        submitted = body.createTransactionRequest.transactionRequest.payment.opaqueData.dataDescriptor;
        return { data: `{"reference":${submitted}}` };
    };

    const logged = [];
    console.log = (...args) => {
        logged.push(util.format(...args));
    };

    let res;
    try{
        res = await supertest(app)
            .post('/authorizenet/checkout_action')
            .send({
                opaqueData: {
                    dataDescriptor: `\r\n"${forged}"`,
                    dataValue: 'value'
                }
            });
    }finally{
        console.log = originalLog;
    }

    // Guard against passing only because the decline path was never reached
    t.is(res.status, 400);
    t.true(submitted.includes(forged));

    const lines = logged.join('\n').split(/\r\n|\r|\n/);
    t.false(
        lines.some(line => line.startsWith(`"${forged}`)),
        'Log injection: user input started a new line in the server log'
    );
});
