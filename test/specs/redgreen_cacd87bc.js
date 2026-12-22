const { serial: test } = require('ava');
const { runBefore, g } = require('../helper');

test.before(async () => {
    await runBefore();
});

test('[Fail] POST /admin/validatePermalink without a CSRF token is rejected', async t => {
    // Log in as admin so the session cookie is attached to the agent
    await g.request
        .post('/admin/login_action')
        .send({ email: g.users[0].userEmail, password: 'test' })
        .expect(200);

    // State-changing admin POST route sent with NO csrf-token header
    const res = await g.request
        .post('/admin/validatePermalink')
        .send({ permalink: 'redgreen-no-such-permalink' });

    // Safe behaviour: csurf rejects the request with 403 (EBADCSRFTOKEN).
    // Vulnerable code has no csrfProtection middleware on this route and answers 200.
    t.is(res.status, 403);
});

test('[Success] POST /admin/validatePermalink with a valid CSRF token still works', async t => {
    const res = await g.request
        .post('/admin/validatePermalink')
        .set('csrf-token', g.csrf)
        .send({ permalink: 'redgreen-no-such-permalink' });

    t.is(res.status, 200);
});
