const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// SonarQube javascript:S4502 - POST /admin/settings/menu/update has no CSRF protection
const original = { title: 'redgreen_730d1b10', link: '/redgreen-original', order: 1 };

let originalMenu;
let menuSeeded = false;

// The route responds before the database write completes, so give the write time to land
const settle = () => new Promise(resolve => setTimeout(resolve, 500));

test.before(async () => {
    await runBefore();

    originalMenu = await g.db.menu.findOne({});
    await g.db.menu.updateOne({}, { $set: { items: [original] } }, { upsert: true });
    menuSeeded = true;
});

// Put the menu back how it was found
test.after.always(async () => {
    if(!menuSeeded){
        return;
    }
    if(originalMenu){
        await g.db.menu.replaceOne({ _id: originalMenu._id }, originalMenu);
    }else{
        await g.db.menu.deleteMany({});
    }
});

test('[Security] Menu update without a CSRF token must be rejected', async t => {
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    // Guard against passing only because authentication failed
    t.is(login.status, 200);

    // What a cross-site HTML form would send: the admin's cookies, but no token
    const forged = await g.request
        .post('/admin/settings/menu/update')
        .type('form')
        .send({
            navId: original.title,
            navMenu: 'forged title',
            navLink: 'https://attacker.example/'
        });
    await settle();
    const afterForged = await g.db.menu.findOne({});

    t.true(forged.status >= 400 && forged.status < 500, `CSRF: tokenless request got status ${forged.status}`);
    t.is(afterForged.items[0].title, original.title, 'CSRF: tokenless request changed the menu title');
    t.is(afterForged.items[0].link, original.link, 'CSRF: tokenless request changed the menu link');

    // The same update with a valid token must still work
    const genuine = await g.request
        .post('/admin/settings/menu/update')
        .set('csrf-token', g.csrf)
        .type('form')
        .send({
            navId: afterForged.items[0].title,
            navMenu: 'genuine title',
            navLink: '/genuine'
        });
    await settle();
    const afterGenuine = await g.db.menu.findOne({});

    t.is(genuine.status, 200);
    t.is(afterGenuine.items[0].title, 'genuine title');
});
