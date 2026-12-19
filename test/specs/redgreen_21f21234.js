const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

let productId;

test.before(async () => {
    await runBefore();

    // A product owned by this test, so the seeded data is left alone
    const product = await g.db.products.insertOne({
        productTitle: 'CSRF attack target',
        productPermalink: 'redgreen-21f21234-csrf-target',
        productPrice: 1,
        productPublished: false,
        productImage: '/uploads/placeholder.png',
        productImages: []
    });
    productId = product.insertedId;

    // The victim is an admin with a live session
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);
});

test.after.always(async () => {
    if(productId){
        await g.db.products.deleteOne({ _id: productId });
    }
});

test('[Fail] Cross-site form post without a CSRF token cannot add an image by URL', async t => {
    const imageUrl = 'https://attacker.example/forged.png';

    // What a hostile page can make the admin's browser send: a plain form post
    // carrying the admin's cookies, but no CSRF token
    const res = await g.request
        .post('/admin/file/url')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .type('form')
        .send({
            productId: productId.toString(),
            imageUrl: imageUrl
        });

    const product = await g.db.products.findOne({ _id: productId });
    t.false(product.productImages.includes(imageUrl), 'forged request changed the product');
    t.is(res.status, 403, 'forged request was not rejected');
});

test('[Success] Admin request with a CSRF token can add an image by URL', async t => {
    const imageUrl = 'https://images.example/legitimate.png';

    const res = await g.request
        .post('/admin/file/url')
        .set('csrf-token', g.csrf)
        .send({
            productId: productId.toString(),
            imageUrl: imageUrl
        });

    t.is(res.status, 200);
    const product = await g.db.products.findOne({ _id: productId });
    t.true(product.productImages.includes(imageUrl));
});
