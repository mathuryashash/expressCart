const util = require('util');
const express = require('express');
const supertest = require('supertest');
const axios = require('axios');
const {
    serial: test
} = require('ava');
const authorizenet = require('../../lib/payments/authorizenet');

// The authorizenet gateway is not enabled in config/settings.json, so the running
// app does not mount it. Mount the router under test on its own, with the gateway
// and database faked, so no network or MongoDB is needed.
const originalPost = axios.post;
const originalLog = console.log;

test.after.always(() => {
    axios.post = originalPost;
    console.log = originalLog;
});

const buildApp = () => {
    const collection = {
        insertOne: async (doc) => ({ insertedId: 'fake-id', ops: [doc] }),
        updateOne: async () => ({}),
        find: () => ({ toArray: async () => [] })
    };
    const app = express();
    app.db = { transactions: collection, orders: collection };
    app.config = { currencyISO: 'USD' };
    app.use(express.json());
    app.use((req, res, next) => {
        req.session = { totalCartAmount: 10 };
        next();
    });
    app.use('/authorizenet', authorizenet);
    return app;
};

test('[Security] Declined payment logging must not allow forged log lines', async t => {
    const forged = 'FORGED: Payment approved for order 999';

    // Gateway declines the payment and echoes the submitted value back verbatim
    axios.post = async (url, body) => {
        const { dataValue } = body.createTransactionRequest.transactionRequest.payment.opaqueData;
        return {
            data: `{"transactionResponse":{"responseCode":"2","transHash":"abc123"},"echo":${dataValue}}`
        };
    };

    const logged = [];
    console.log = (...args) => {
        logged.push(util.format(...args));
    };

    let res;
    try{
        res = await supertest(buildApp())
            .post('/authorizenet/checkout_action')
            .send({
                opaqueData: {
                    dataDescriptor: 'COMMON.ACCEPT.INAPP.PAYMENT',
                    // Valid JSON containing line breaks around the forged entry
                    dataValue: `[\r\n"${forged}"\r\n]`
                }
            });
    }finally{
        console.log = originalLog;
        axios.post = originalPost;
    }

    // Guard: the request went through the declined payment branch
    t.is(res.status, 400);
    t.is(res.body.orderId, 'fake-id');

    // No log entry may carry the user's text onto a line of its own
    const forgedEntries = logged.filter((entry) => {
        return entry.split(/\r\n|\r|\n/).slice(1).some((line) => line.includes(forged));
    });
    t.deepEqual(forgedEntries, [], 'Log injection: user input created a new log line');
});
