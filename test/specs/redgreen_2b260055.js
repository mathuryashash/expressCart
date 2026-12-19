const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// javascript:S4502 - POST /admin/settings/menu/new changes state without CSRF protection
const forgedTitle = 'redgreen-2b260055-forged';
const legitTitle = 'redgreen-2b260055-legit';

let menuExisted;

const findItem = async (title) => {
    const menu = await g.db.menu.findOne({});
    return ((menu && menu.items) || []).find(item => item.title === title);
};

// The route responds before the database write has finished, so poll for it
const waitForItem = async (title) => {
    for(let i = 0; i < 20; i++){
        if(await findItem(title)){
            return true;
        }
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
};

test.before(async () => {
    await runBefore();
    menuExisted = Boolean(await g.db.menu.findOne({}));

    // Log in as admin. The token is sent so that login keeps working if CSRF covers it too
    await g.request
        .post('/admin/login_action')
        .set('csrf-token', g.csrf)
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
});

test.after.always(async () => {
    await g.db.menu.updateOne({}, { $pull: { items: { title: { $in: [forgedTitle, legitTitle] } } } });
    if(!menuExisted){
        await g.db.menu.deleteOne({ items: { $size: 0 } });
    }
});

// Control: the admin's own request, carrying a valid token, must keep working
test('[Success] Create a menu item with a CSRF token', async t => {
    const csrf = await g.request
        .get('/admin/csrf');

    const res = await g.request
        .post('/admin/settings/menu/new')
        .set('csrf-token', csrf.body.csrf)
        .send({
            navMenu: legitTitle,
            navLink: '/legit'
        });

    t.is(res.status, 200);
    t.true(await waitForItem(legitTitle));
});

// Attack: another site submits a form using the logged in admin's cookies
test('[Fail] Forged cross-site request cannot create a menu item', async t => {
    const res = await g.request
        .post('/admin/settings/menu/new')
        .set('Origin', 'http://attacker.example')
        .set('Referer', 'http://attacker.example/csrf.html')
        .type('form')
        .send({
            navMenu: forgedTitle,
            navLink: 'http://attacker.example/phish'
        });

    t.is(res.status, 403, 'a request without a CSRF token must be rejected');
    t.false(await waitForItem(forgedTitle), 'the forged menu item must not be saved');
});
