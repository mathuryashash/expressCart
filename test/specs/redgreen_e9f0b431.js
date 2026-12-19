const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const forgedSlug = 'redgreen-e9f0b431-csrf-forged-page';

test.before(async () => {
    await runBefore();
});

test.after.always(async () => {
    if(g.db.pages){
        await g.db.pages.deleteMany({ pageSlug: forgedSlug });
    }
});

test('[Security] A forged cross-site request without a CSRF token cannot create a page', async t => {
    // The admin has a logged in session
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // Another site submits a plain HTML form using the admin's cookies.
    // It has no way of knowing the CSRF token, so none is sent.
    const res = await g.request
        .post('/admin/settings/page')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/attack.html')
        .type('form')
        .send({
            pageName: 'Forged page',
            pageSlug: forgedSlug,
            pageEnabled: 'true',
            pageContent: 'Content injected by a cross-site request.'
        });

    const forgedPages = await g.db.pages.countDocuments({ pageSlug: forgedSlug });
    t.is(forgedPages, 0, 'the forged request must not write to the database');
    t.is(res.status, 403, 'the forged request must be rejected');
});
