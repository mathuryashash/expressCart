const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const pageSlug = 'redgreen-e9f0b431-csrf-page';

test.before(async () => {
    await runBefore();
});

test.after.always(async () => {
    await g.db.pages.deleteMany({ pageSlug });
});

test('[Security] A forged cross-site request without a CSRF token must not create a page', async t => {
    // The admin has a logged in session
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // A form on another site submits to the app: the browser attaches the
    // admin's cookies, but the attacker cannot supply a CSRF token
    const res = await g.request
        .post('/admin/settings/page')
        .set('Origin', 'http://attacker.example')
        .set('Referer', 'http://attacker.example/forged.html')
        .type('form')
        .send({
            pageName: 'Forged page',
            pageSlug,
            pageEnabled: 'true',
            pageContent: 'Content planted by a cross-site request'
        });

    const forgedPages = await g.db.pages.countDocuments({ pageSlug });
    t.is(forgedPages, 0, 'The forged request created a page');
    t.is(res.status, 403, 'The request without a CSRF token was not rejected');
});
