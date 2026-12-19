const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

test.before(async () => {
    await runBefore();

    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);
});

test('[Security] Admin search rejects a session-authenticated POST without a CSRF token', async t => {
    // What a form on another site would send: session cookie, urlencoded body, no token
    const res = await g.request
        .post('/admin/searchall')
        .set('Origin', 'http://attacker.example')
        .type('form')
        .send({ searchValue: 'a' });

    t.is(res.status, 403, 'POST /admin/searchall was accepted without a CSRF token');
});

test('[Success] Admin search accepts a POST with a valid CSRF token', async t => {
    const res = await g.request
        .post('/admin/searchall')
        .set('csrf-token', g.csrf)
        .type('form')
        .send({ searchValue: 'a' })
        .expect(200);

    t.true(Array.isArray(res.body.products));
});
