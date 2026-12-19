const http = require('http');
const express = require('express');
const supertest = require('supertest');
const {
    serial: test
} = require('ava');
const configLib = require('../../lib/config');

// jssecurity:S7044 - API traversal in lib/payments/verifone.js
// The transaction_id returned by the checkout lookup is placed in the path of
// an authenticated API request. It must not be able to change the endpoint.
// A local server stands in for the Verifone API and records the requested paths.
const checkoutId = '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c';
const checkoutPath = `/oidc/checkout-service/v2/checkout/${checkoutId}`;
const transactionPrefix = '/oidc/api/v2/transaction/';
const requestedPaths = [];

const verifoneStub = http.createServer((req, res) => {
    requestedPaths.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    if(req.url === checkoutPath){
        res.end(JSON.stringify({ transaction_id: '../../../../redgreen-traversal' }));
        return;
    }
    res.end(JSON.stringify({ status: 'DECLINED' }));
});

let request;

test.before(async () => {
    await new Promise(resolve => verifoneStub.listen(0, '127.0.0.1', resolve));

    // Verifone is not an enabled gateway in the test settings, so supply its
    // config and mount the real route on a small app. Must happen before the
    // route module is required.
    configLib.getPaymentConfig = () => ({
        userId: 'test',
        apiKey: 'test',
        currency: 'USD',
        baseUrl: `http://127.0.0.1:${verifoneStub.address().port}`
    });

    const app = express();
    app.config = {};
    app.use((req, res, next) => {
        req.session = { verifoneCheckout: checkoutId };
        next();
    });
    app.use('/verifone', require('../../lib/payments/verifone'));
    request = supertest(app);
});

test.after.always(async () => {
    await new Promise(resolve => verifoneStub.close(resolve));
});

test('[Security] Verifone transaction_id must not traverse to another API path', async t => {
    await request.get('/verifone/checkout_return');

    // Guard against passing only because the route never reached the API
    t.is(requestedPaths[0], checkoutPath);

    // Rejecting the ID or encoding it into a single path segment are both safe
    const escaped = requestedPaths.slice(1).filter(path => !path.startsWith(transactionPrefix));
    t.deepEqual(escaped, [], 'API traversal: an authenticated request left the transaction endpoint');
});
