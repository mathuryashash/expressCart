const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// jssecurity:S2631 - /admin/searchall compiles user input into a RegExp.
const marker = 'redgreen_93a3f4d2';
let decoyId;

test.before(async () => {
    await runBefore();

    // A product which `(a+)+$` matches as a regex, but which does not contain that text
    const decoy = await g.db.products.insertOne({
        productPermalink: marker,
        productTitle: `${marker} aaaaaaaaaaaaaaaa`,
        productDescription: marker,
        productPrice: '1.00',
        // Sorts first so the route's result limit cannot drop it
        productAddedDate: new Date(0)
    });
    decoyId = decoy.insertedId;

    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);
});

test.after.always(async () => {
    if(decoyId){
        await g.db.products.deleteOne({ _id: decoyId });
    }
});

const search = (searchValue) => {
    return g.request
        .post('/admin/searchall')
        .send({ searchValue });
};

const foundDecoy = (res) => {
    return (res.body.products || []).some(product => String(product._id) === String(decoyId));
};

test('[Success] Admin search finds a product by plain text', async t => {
    const res = await search(marker);

    t.is(res.status, 200);
    t.true(foundDecoy(res));
});

test('[Fail] Admin search must not run user input as a regular expression (ReDoS)', async t => {
    // A nested quantifier, the shape which causes catastrophic backtracking
    const res = await search('(a+)+$');

    // Either searching for the literal text or rejecting the input is safe
    t.true([200, 400].includes(res.status), `unexpected status ${res.status}`);
    t.false(foundDecoy(res), 'search input was evaluated as a regular expression');
});
