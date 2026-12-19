const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

test.before(async () => {
    await runBefore();

    // Login as admin, so the agent holds an authenticated session cookie
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);
});

test('[Security] Validate permalink accepts a request carrying a valid CSRF token', async t => {
    const res = await g.request
        .post('/admin/validatePermalink')
        .set('csrf-token', g.csrf)
        .send({ permalink: 'redgreen-cacd87bc-unused-permalink' });

    t.is(res.status, 200);
    t.is(res.body.message, 'Permalink validated successfully');
});

test('[Security] Validate permalink rejects a forged form post without a CSRF token', async t => {
    // What another site can make the admin's browser send: a plain form post
    // which carries the cookies but no CSRF token
    const res = await g.request
        .post('/admin/validatePermalink')
        .set('Origin', 'http://attacker.example')
        .type('form')
        .send({ permalink: 'redgreen-cacd87bc-unused-permalink' });

    t.is(res.status, 403, 'CSRF: a POST without a token was processed');
});
