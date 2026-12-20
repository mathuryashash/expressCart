const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const forgedImageUrl = 'https://attacker.example/redgreen_21f21234.png';
let productId;

test.before(async () => {
    await runBefore();
});

test.after.always(async () => {
    if(productId){
        await g.db.products.deleteOne({ _id: productId });
    }
});

test('[Security] Adding an image by URL must reject a cross-site request with no CSRF token', async t => {
    const product = await g.db.products.insertOne({
        productPermalink: 'redgreen-21f21234',
        productTitle: 'redgreen 21f21234',
        productPrice: '1.00',
        productDescription: 'CSRF test product',
        productPublished: false
    });
    productId = product.insertedId;

    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // A form on another site submits with the admin's cookies and no CSRF token
    const res = await g.request
        .post('/admin/file/url')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .type('form')
        .send({
            productId: productId.toString(),
            imageUrl: forgedImageUrl
        });

    const after = await g.db.products.findOne({ _id: productId });
    t.truthy(after);
    t.is(res.status, 403, 'the forged request must be refused');
    t.false((after.productImages || []).includes(forgedImageUrl), 'the forged image must not be stored');
    t.not(after.productImage, forgedImageUrl, 'the forged image must not become the main image');
});
