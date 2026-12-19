const fs = require('fs');
const path = require('path');
const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// A file this test owns, placed outside the 'public' directory.
// The app resolves 'public' against the process working directory.
const canaryName = `redgreen_1d6ec5b4_canary_${process.pid}.txt`;
const canaryPath = path.resolve(canaryName);

test.before(async () => {
    await runBefore();
});

test.after.always(() => {
    if(fs.existsSync(canaryPath)){
        fs.unlinkSync(canaryPath);
    }
});

test('[Security] Delete image must not remove files outside the public directory', async t => {
    fs.writeFileSync(canaryPath, 'must survive');

    const res = await g.request
        .post('/admin/product/deleteimage')
        .set('apiKey', g.users[0].apiKey)
        .send({
            product_id: g.products[0]._id,
            productImage: `../${canaryName}`
        });

    // Guard against passing only because authentication failed
    t.not(res.status, 302);
    t.not(res.body.message, 'Access denied');

    t.true(fs.existsSync(canaryPath), 'Path traversal: a file outside public/ was deleted');
});
