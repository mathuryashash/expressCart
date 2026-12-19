const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// A product this test owns. The title is deliberately short and harmless,
// so evaluating the attack pattern against it returns at once.
const marker = 'rgredos9270';
const productTitle = `${marker}aaaaaaaaaaaa`;
let productId;

test.before(async () => {
    await runBefore();

    const inserted = await g.db.products.insertOne({
        productPermalink: `${marker}-product`,
        productTitle,
        productDescription: 'ReDoS test product',
        productPrice: '1.00',
        productPublished: false,
        // Oldest date, so it is inside the search result limit
        productAddedDate: new Date(0)
    });
    productId = inserted.insertedId;
});

test.after.always(async () => {
    if(productId){
        await g.db.products.deleteOne({ _id: productId });
    }
});

const search = (searchValue) => g.request
    .post('/admin/searchall')
    .send({ searchValue });

const foundOwnProduct = (res) => (res.body.products || [])
    .some(product => product._id === productId.toString());

test('[Security] Admin search must not evaluate user input as a regular expression', async t => {
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });

    // Control: a plain text search is authenticated and finds the product
    const control = await search(marker);
    t.is(control.status, 200);
    t.true(foundOwnProduct(control));

    // A nested quantifier (catastrophic backtracking shape). No product contains
    // this text literally, so a match means the input was run as a regex.
    const res = await search(`^${marker}(a+)+$`);
    t.false(foundOwnProduct(res), 'ReDoS: searchValue was evaluated as a regular expression');
});
