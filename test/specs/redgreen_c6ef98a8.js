const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// javascript:S4502 - POST /admin/settings/menu/delete has no CSRF protection.
// A form on another site can make a logged in admin's browser delete a menu item.

const menuItems = [
    { title: 'redgreen_c6ef98a8 first', link: '/redgreen-first', order: 1 },
    { title: 'redgreen_c6ef98a8 second', link: '/redgreen-second', order: 2 }
];

let originalMenu;
let menuSeeded = false;

test.before(async () => {
    await runBefore();

    // Seed a known menu, keeping whatever was there before
    originalMenu = await g.db.menu.findOne({});
    await g.db.menu.updateOne({}, { $set: { items: menuItems } }, { upsert: true });
    menuSeeded = true;
});

test.after.always(async () => {
    if(!menuSeeded){
        return;
    }
    if(originalMenu){
        await g.db.menu.replaceOne({ _id: originalMenu._id }, originalMenu);
    }else{
        await g.db.menu.deleteOne({});
    }
});

test('[Security] A cross-site request without a CSRF token cannot delete a menu item', async t => {
    // The admin logs in as normal
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // Forged form post: the session cookie is sent, but no CSRF token
    const res = await g.request
        .post('/admin/settings/menu/delete')
        .set('Origin', 'http://attacker.example')
        .set('Referer', 'http://attacker.example/csrf.html')
        .type('form')
        .send({ menuId: '0' });

    const menu = await g.db.menu.findOne({});
    t.deepEqual(menu.items, menuItems, 'the forged request must not change the menu');
    t.is(res.status, 403, 'the forged request must be rejected');
});
