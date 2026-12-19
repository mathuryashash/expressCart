const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// SonarQube jssecurity:S2631 - POST /admin/searchall compiles searchValue
// straight into a RegExp, so the caller controls the pattern MongoDB executes.
// The safe behaviour is to treat searchValue as literal text.

test.before(async () => {
    await runBefore();
});

const search = async (searchValue) => {
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });

    return g.request
        .post('/admin/searchall')
        .send({ searchValue });
};

test('[Success] Admin search still finds a product by literal text', async t => {
    const res = await search('Backpack');

    t.is(res.status, 200);
    t.true(res.body.products.some(product => product.productTitle === 'Scout Backpack'));
});

test('[Fail] Admin search must not execute a user supplied regex', async t => {
    // Nested quantifiers are the building block of a ReDoS payload. This one is
    // deliberately cheap to run: it proves the pattern is executed without
    // stalling the database. No product contains this text literally.
    const res = await search('^(Scout ?)+(Backpack ?)+$');

    t.is(res.status, 200);
    t.deepEqual(res.body.products.map(product => product.productTitle), []);
});
