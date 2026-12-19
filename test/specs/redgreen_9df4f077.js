const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// jssecurity:S2631 - POST /admin/searchall compiles searchValue into a RegExp
// unescaped, so the caller controls the pattern MongoDB runs (ReDoS).
// Safe behaviour: the search value is never interpreted as a regex.

const search = (searchValue) => {
    return g.request
        .post('/admin/searchall')
        .send({ searchValue });
};

test.before(async () => {
    await runBefore();

    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
});

test('[Success] Admin search finds a product by plain text', async t => {
    // Control: proves the login and the search route work
    const res = await search('Duckworth');

    t.is(res.status, 200);
    t.true(res.body.products.some(product => product.productTitle === 'Duckworth Woolfill Jacket'));
});

test('[Fail] Admin search does not run a nested quantifier supplied by the user', async t => {
    // No product contains this text literally. It only matches if run as a regex.
    // Same shape as a ReDoS payload, but cheap to evaluate so the test cannot hang.
    const res = await search('^(Duck)+worth');

    t.deepEqual((res.body.products || []).map(product => product.productTitle), []);
});

test('[Fail] Admin search does not treat wildcards as regex operators', async t => {
    // Nothing in the test data contains a literal ".*"
    const res = await search('.*');

    t.deepEqual(res.body.customers || [], []);
    t.deepEqual(res.body.orders || [], []);
    t.deepEqual(res.body.products || [], []);
});
