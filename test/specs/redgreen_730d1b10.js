const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const originalTitle = 'redgreen_730d1b10 original';
const originalLink = '/redgreen-original';
const forgedTitle = 'redgreen_730d1b10 forged';
const forgedLink = 'https://attacker.example/phish';

let originalMenu;
let menuSeeded = false;

test.before(async () => {
    await runBefore();

    // Seed a known menu item, remembering what was there before
    originalMenu = await g.db.menu.findOne({});
    await g.db.menu.updateOne({}, {
        $set: { items: [{ title: originalTitle, link: originalLink, order: 0 }] }
    }, { upsert: true });
    menuSeeded = true;
});

test.after.always(async () => {
    if(!menuSeeded){
        return;
    }
    if(originalMenu){
        await g.db.menu.replaceOne({ _id: originalMenu._id }, originalMenu);
        return;
    }
    await g.db.menu.deleteMany({});
});

test('[Fail] Update a menu item with a forged request lacking a CSRF token', async t => {
    // The admin has a logged in session
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);

    // What a form on another site would submit: the session cookie rides along,
    // but the attacker cannot read the CSRF token so none is sent
    const res = await g.request
        .post('/admin/settings/menu/update')
        .set('Origin', 'https://attacker.example')
        .type('form')
        .send({
            navId: originalTitle,
            navMenu: forgedTitle,
            navLink: forgedLink
        });

    // The route responds without waiting for the database write, so allow it to land
    await new Promise(resolve => setTimeout(resolve, 500));
    const menu = await g.db.menu.findOne({});

    t.is(res.status, 403, 'request without a CSRF token must be rejected');
    t.is(menu.items[0].title, originalTitle, 'forged request must not change the menu title');
    t.is(menu.items[0].link, originalLink, 'forged request must not change the menu link');
});
