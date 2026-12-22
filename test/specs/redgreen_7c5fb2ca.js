const { serial: test } = require('ava');
const { runBefore, g } = require('../helper');

test.before(async () => {
    await runBefore();
});

test('[Fail] POST /admin/file/upload without a CSRF token is rejected', async t => {
    // Log in as admin so the session cookie is attached to the agent
    await g.request
        .post('/admin/login_action')
        .send({ email: g.users[0].userEmail, password: 'test' })
        .expect(200);

    // State-changing admin upload route sent with NO csrf-token header.
    // A disallowed file type is used so the handler never persists anything
    // (it deletes the multer temp file and answers 400).
    const res = await g.request
        .post('/admin/file/upload')
        .field('productId', g.products[0]._id.toString())
        .attach('uploadFile', Buffer.from('redgreen'), 'redgreen.exe');

    // Safe behaviour: csurf rejects the request with 403 (EBADCSRFTOKEN).
    // Vulnerable code has no csrfProtection middleware on this route and
    // processes the request, answering 400 (file type not allowed).
    t.is(res.status, 403);
});

test('[Success] POST /admin/file/upload with a valid CSRF token is not rejected by CSRF', async t => {
    const res = await g.request
        .post('/admin/file/upload')
        .set('csrf-token', g.csrf)
        .field('productId', g.products[0]._id.toString())
        .attach('uploadFile', Buffer.from('redgreen'), 'redgreen.exe');

    // Passes CSRF check, then rejected for the disallowed file type
    t.is(res.status, 400);
});
