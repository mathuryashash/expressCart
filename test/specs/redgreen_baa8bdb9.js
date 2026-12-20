const http = require('http');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const paymentConfigModule = require('../../lib/config');

// The Verifone gateway is not enabled in the default settings, so the running
// app does not mount this route. The real router is mounted here instead, with
// its base URL pointed at a local fake gateway so that the request paths seen
// are the ones actually sent over the wire.

const transactionPrefix = '/oidc/api/v2/transaction/';
const checkoutPath = '/oidc/checkout-service/v2/checkout/test-checkout-id';
const maliciousId = '../../../redgreen_baa8bdb9/admin';

const requestedPaths = [];
let gateway;

test.before(async () => {
    gateway = http.createServer((req, res) => {
        requestedPaths.push(req.url);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(req.url === checkoutPath
            ? { transaction_id: maliciousId }
            : { status: 'SALE DECLINED' }));
    });
    await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve));
});

test.after.always(async () => {
    await new Promise((resolve) => gateway.close(resolve));
});

test('[Security] Gateway transaction_id must not traverse to another API path', async t => {
    // Must be replaced before the router is loaded, as it keeps its own reference
    paymentConfigModule.getPaymentConfig = () => ({
        userId: 'test-user',
        apiKey: 'test-key',
        currency: 'USD',
        baseUrl: `http://127.0.0.1:${gateway.address().port}`
    });
    const verifone = require('../../lib/payments/verifone');

    const app = express();
    app.config = {};
    app.db = {
        transactions: {
            // Stop the request after the gateway calls under test
            insertOne: async () => { throw new Error('stop after gateway calls'); }
        }
    };
    app.use((req, res, next) => {
        req.session = { verifoneCheckout: 'test-checkout-id' };
        next();
    });
    app.use('/verifone', verifone);

    await supertest(app).get('/verifone/checkout_return');

    // Guard against passing only because the handler was never exercised
    t.is(requestedPaths[0], checkoutPath, 'The checkout lookup did not reach the fake gateway');

    // Rejecting the ID (no further call) or encoding it are both safe
    const escaped = requestedPaths
        .slice(1)
        .filter((path) => !path.startsWith(transactionPrefix));

    t.deepEqual(escaped, [], 'API traversal: the authenticated request left the transaction endpoint');
});
