const {
    serial: test
} = require('ava');
const fs = require('fs');
const path = require('path');
const {
    runBefore,
    g
} = require('../helper');

const fileName = 'redgreen_7c5fb2ca.png';
const payload = Buffer.from('redgreen_7c5fb2ca forged cross-site upload');
const uploadRoot = path.join('public', 'uploads');

let productId;

test.before(async () => {
    await runBefore();

    // A product of our own with no main image, so any change is visible
    const product = await g.db.products.insertOne({
        productPermalink: 'redgreen-7c5fb2ca',
        productTitle: 'redgreen 7c5fb2ca',
        productPrice: '1.00',
        productPublished: false
    });
    productId = product.insertedId;
});

test.after.always(async () => {
    if(productId){
        const productDir = path.join(uploadRoot, productId.toString());
        const uploaded = path.join(productDir, fileName);
        if(fs.existsSync(uploaded)){
            fs.unlinkSync(uploaded);
        }
        if(fs.existsSync(productDir)){
            fs.rmdirSync(productDir);
        }
        await g.db.products.deleteOne({ _id: productId });
    }

    // Multer temp files left behind if the request is rejected after parsing
    if(fs.existsSync(uploadRoot)){
        for(const entry of fs.readdirSync(uploadRoot)){
            const entryPath = path.join(uploadRoot, entry);
            if(fs.statSync(entryPath).isFile() && fs.readFileSync(entryPath).equals(payload)){
                fs.unlinkSync(entryPath);
            }
        }
    }
});

test('[Security] File upload without a CSRF token is rejected', async t => {
    // Login as admin, giving the agent an authenticated session cookie
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // Forged cross-site form post: the cookies are sent, but no CSRF token
    const res = await g.request
        .post('/admin/file/upload')
        .set('Origin', 'http://attacker.example')
        .field('productId', productId.toString())
        .attach('uploadFile', payload, fileName);

    const product = await g.db.products.findOne({ _id: productId });

    t.is(res.status, 403, 'upload without a CSRF token must be forbidden');
    t.falsy(product.productImage, 'forged request must not change the product image');
    t.false(
        fs.existsSync(path.join(uploadRoot, productId.toString(), fileName)),
        'forged request must not store a file'
    );
});
