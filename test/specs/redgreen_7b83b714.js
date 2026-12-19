const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

let originalMenu;
let menuSeeded = false;

test.before(async () => {
    await runBefore();
});

test.after.always(async () => {
    // Put the menu back the way it was found
    if(!menuSeeded){
        return;
    }
    if(originalMenu){
        await g.db.menu.updateOne({ _id: originalMenu._id }, { $set: { items: originalMenu.items } });
    }else{
        await g.db.menu.deleteMany({});
    }
});

const getTitlesInOrder = async () => {
    const menu = await g.db.menu.findOne({});
    return menu.items
        .slice()
        .sort((a, b) => a.order - b.order)
        .map(item => item.title);
};

test('[Security] Menu order must not change on a POST without a CSRF token', async t => {
    originalMenu = await g.db.menu.findOne({});
    await g.db.menu.updateOne({}, {
        $set: {
            items: [
                { title: 'redgreen-first', link: 'redgreen-first', order: 0 },
                { title: 'redgreen-second', link: 'redgreen-second', order: 1 }
            ]
        }
    }, { upsert: true });
    menuSeeded = true;

    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // What a form on another site can make the victim's browser send:
    // the cookies ride along, but there is no CSRF token
    const res = await g.request
        .post('/admin/settings/menu/saveOrder')
        .set('Origin', 'http://attacker.example')
        .type('form')
        .send('order%5B%5D=redgreen-second&order%5B%5D=redgreen-first');

    // The route replies before its database write finishes, so give it time
    await new Promise(resolve => setTimeout(resolve, 1000));

    t.is(res.status, 403, 'CSRF: a request without a token was accepted');
    t.deepEqual(await getTitlesInOrder(), ['redgreen-first', 'redgreen-second']);
});
