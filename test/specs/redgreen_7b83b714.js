const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

let originalMenus = [];

test.before(async () => {
    await runBefore();

    // Swap in a known menu, keeping whatever was there to restore it later
    originalMenus = await g.db.menu.find({}).toArray();
    await g.db.menu.deleteMany({});
    await g.db.menu.insertOne({
        items: [
            { title: 'redgreen first', link: '/first', order: 0 },
            { title: 'redgreen second', link: '/second', order: 1 }
        ]
    });
});

test.after.always(async () => {
    if(!g.db.menu){
        return;
    }
    await g.db.menu.deleteMany({});
    if(originalMenus.length > 0){
        await g.db.menu.insertMany(originalMenus);
    }
});

test('[Security] A forged cross-site request without a CSRF token cannot reorder the menu', async t => {
    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // What a form auto-submitted by another site sends: the session cookie, no CSRF token
    const res = await g.request
        .post('/admin/settings/menu/saveOrder')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .type('form')
        .send('order[]=redgreen+second&order[]=redgreen+first');

    // The route responds before the database write finishes, so give it time to land
    await new Promise(resolve => setTimeout(resolve, 500));
    const menu = await g.db.menu.findOne({});
    const orderByTitle = menu.items.reduce((acc, item) => {
        acc[item.title] = item.order;
        return acc;
    }, {});

    t.true(res.status >= 400 && res.status < 500, `forged request was accepted with status ${res.status}`);
    t.deepEqual(orderByTitle, { 'redgreen first': 0, 'redgreen second': 1 }, 'forged request changed the menu order');
});
