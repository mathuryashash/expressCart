const { serial: test } = require('ava');
const { runBefore, g } = require('../helper');

test.before(async () => {
    await runBefore();
});

test('[Fail] POST /admin/setup_action without a CSRF token is rejected', async t => {
    // Users already exist in the test database, so the handler is a no-op
    // ("Already setup.") and nothing is persisted.
    const res = await g.request
        .post('/admin/setup_action')
        .send({
            usersName: 'redgreen',
            userEmail: 'redgreen@example.com',
            userPassword: 'redgreen'
        });

    // Safe behaviour: csurf rejects the request with 403 (EBADCSRFTOKEN).
    // Vulnerable code has no csrfProtection middleware on this route and
    // processes the request, answering 200.
    t.is(res.status, 403);
});

test('[Success] POST /admin/setup_action with a valid CSRF token is not rejected by CSRF', async t => {
    const res = await g.request
        .post('/admin/setup_action')
        .set('csrf-token', g.csrf)
        .send({
            usersName: 'redgreen',
            userEmail: 'redgreen@example.com',
            userPassword: 'redgreen'
        });

    // Passes the CSRF check, then the handler refuses because users exist
    t.is(res.status, 200);
    t.is(res.body.message, 'Already setup.');
});
