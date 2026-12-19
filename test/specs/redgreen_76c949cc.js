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

const search = (searchValue) => {
    return g.request
        .post('/admin/searchall')
        .send({ searchValue });
};

test('[Security] Search input must not be executed as a regular expression', async t => {
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });

    // Control: an ordinary search works, so empty results below are not caused by a failed login
    const control = await search('Duckworth');
    t.is(control.status, 200);
    t.true(control.body.products.some(product => product.productTitle === 'Duckworth Woolfill Jacket'));

    // A quantified group is the building block of a ReDoS payload such as '(a+)+$'.
    // These ones are deliberately cheap, so the test never stalls the database.
    // No seeded record contains either string literally, so a match means the
    // input was run as a pattern. A safe handler may return nothing or reject it.
    const productRes = await search('^(Duck)+worth');
    t.deepEqual(productRes.body.products || [], [], 'ReDoS: user input ran as a regex against products');

    const personRes = await search('^(Test)+y');
    t.deepEqual(personRes.body.customers || [], [], 'ReDoS: user input ran as a regex against customers');
    t.deepEqual(personRes.body.orders || [], [], 'ReDoS: user input ran as a regex against orders');
});
