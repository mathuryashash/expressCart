// Attack test for SonarQube jssecurity:S5145 (lib/payments/payway.js, "Declined response payload").
// The payway router is mounted on its own app because payway is not an enabled gateway by default.
// The gateway and the database are stubbed, so no network or MongoDB is used.
// Assumption: the declined gateway response reflects request input back to us.
const util = require('util');
const { serial: test } = require('ava');
const express = require('express');
const supertest = require('supertest');
const got = require('got');
const payway = require('../../lib/payments/payway');

const originalPost = got.post;
const logMethods = ['log', 'info', 'warn', 'error'];
const originalLogs = logMethods.map(method => console[method]);

const restore = () => {
    got.post = originalPost;
    logMethods.forEach((method, i) => { console[method] = originalLogs[i]; });
};

test.after.always(restore);

test('[Fail] Payway declined log does not let request input start a new log line', async t => {
    const app = express();
    app.use(express.urlencoded({ extended: false }));
    app.use((req, res, next) => {
        req.session = { totalCartAmount: 10 };
        next();
    });
    app.use('/payway', payway);
    // Stop the route right after the declined response has been logged
    app.db = {
        transactions: {
            insertOne: async () => { throw new Error('stop after logging'); }
        }
    };

    got.post = async (url, options) => ({
        body: JSON.stringify({
            status: 'declined',
            singleUseTokenId: options.form.singleUseTokenId
        })
    });

    const logged = [];
    logMethods.forEach(method => {
        console[method] = (...args) => { logged.push(util.format(...args)); };
    });

    // Long enough that util.inspect splits the string at its line break
    const prefix = `tok_${'a'.repeat(200)}`;
    const forged = 'FORGED payment approved for order 1234';

    const res = await supertest(app)
        .post('/payway/checkout_action')
        .type('form')
        .send({ singleUseTokenId: `${prefix}\r\n${forged}` });

    restore();

    t.is(res.status, 302);
    const forgedLines = logged
        .join('\n')
        .split(/\r\n|\r|\n/)
        .filter(line => line.includes(forged) && !line.includes(prefix));
    t.deepEqual(forgedLines, [], 'request input started its own log line');
});
