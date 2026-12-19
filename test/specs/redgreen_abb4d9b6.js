const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// jssecurity:S2631 - /admin/searchall builds a RegExp from raw user input.
// `payload` has the nested-quantifier shape used for ReDoS. It is run against
// short decoy values only, so it shows the input being executed as a regex
// without stalling the database. Read literally, it matches none of them.
const marker = 'redgreenabb4zzzzzz';
const payload = '(redgreenabb4z+)+$';

const decoys = {};

test.before(async () => {
    await runBefore();

    const customer = await g.db.customers.insertOne({
        email: 'redgreen_abb4d9b6@example.com',
        firstName: marker,
        lastName: 'Decoy',
        created: new Date()
    });
    decoys.customers = customer.insertedId;

    const order = await g.db.orders.insertOne({
        orderEmail: 'redgreen_abb4d9b6@example.com',
        orderFirstname: marker,
        orderLastname: 'Decoy',
        orderDate: new Date()
    });
    decoys.orders = order.insertedId;

    const product = await g.db.products.insertOne({
        productPermalink: 'redgreen-abb4d9b6',
        productTitle: marker,
        productDescription: 'Decoy',
        productAddedDate: new Date()
    });
    decoys.products = product.insertedId;
});

test.after.always(async () => {
    for(const [collection, _id] of Object.entries(decoys)){
        await g.db[collection].deleteOne({ _id });
    }
});

const search = (searchValue) => {
    return g.request
        .post('/admin/searchall')
        .send({ searchValue });
};

const foundDecoy = (res, collection) => {
    return (res.body[collection] || []).some(doc => String(doc._id) === String(decoys[collection]));
};

test('[Fail] Search input must not be executed as a regular expression', async t => {
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });

    // Control: an ordinary search finds the decoys
    const control = await search(marker);
    t.is(control.status, 200);
    for(const collection of Object.keys(decoys)){
        t.true(foundDecoy(control, collection), `plain search should find the decoy in ${collection}`);
    }

    // Attack: the regex payload must be neutralised
    const res = await search(payload);
    t.true(res.status < 500, `unexpected status ${res.status}`);
    for(const collection of Object.keys(decoys)){
        t.false(foundDecoy(res, collection), `user input was run as a regex against ${collection}`);
    }
});
