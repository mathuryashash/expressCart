const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

test.before(async () => {
    await runBefore();
});

test('[Fail] POST /admin/searchall without a CSRF token is rejected', async t => {
    // Login as admin
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });

    // State-changing style POST with no CSRF token supplied (as a cross-site form would send)
    const res = await g.request
        .post('/admin/searchall')
        .send({
            searchValue: 'test'
        });

    // Safe behaviour: csurf rejects the request with 403 (EBADCSRFTOKEN).
    // Vulnerable code has no csrfProtection on this route and answers 200.
    t.is(res.status, 403);
});
