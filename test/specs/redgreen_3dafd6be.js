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

// SonarQube javascript:S4502 - POST /admin/testEmail has no CSRF protection.
// A request that only rides on the admin's cookies (as a form on another
// site would) must be rejected.
test('[Fail] Cross-site POST to /admin/testEmail without a CSRF token', async t => {
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    const res = await g.request
        .post('/admin/testEmail')
        .set('Origin', 'http://attacker.example')
        .set('Referer', 'http://attacker.example/')
        .type('form')
        .send({});

    t.is(res.status, 403, 'request without a CSRF token was accepted');
});
