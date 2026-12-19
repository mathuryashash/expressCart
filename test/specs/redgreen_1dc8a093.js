const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

test.before(async () => {
    await runBefore();
});

// The status in the URL must be matched as literal text. No seeded order has
// any of these strings as its status, so no order should come back.
const getByStatus = async (status) => {
    return g.request
        .get(`/admin/orders/bystatus/${encodeURIComponent(status)}`)
        .set('apiKey', g.users[0].apiKey);
};

test('[Fail] Nested quantifiers in order status are not run as a regex (ReDoS)', async t => {
    // Harmless against "Paid", but the same construct backtracks exponentially
    // when an attacker picks the pattern
    const res = await getByStatus('(P+)+aid');

    t.true(res.status < 500);
    t.is((res.body.orders || []).length, 0);
});

test('[Fail] Wildcard order status does not match every order', async t => {
    const res = await getByStatus('.*');

    t.true(res.status < 500);
    t.is((res.body.orders || []).length, 0);
});

test('[Success] Literal order status still matches case-insensitively', async t => {
    const res = await getByStatus('paid');

    t.is(res.status, 200);
    t.is(res.body.orders.length, 1);
});
