const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const attackerEmail = 'redgreen_32338c13@attacker.example';
let originalUsers;

test.before(async () => {
    await runBefore();
});

// Put the seeded users back and remove anything the attack created
test.after.always(async () => {
    if(originalUsers && originalUsers.length > 0){
        await g.db.users.deleteMany({});
        await g.db.users.insertMany(originalUsers);
    }
});

test('[Security] Cross-site form post without a CSRF token must not create the admin account', async t => {
    // /admin/setup_action only writes on a fresh install, so remove the users
    originalUsers = await g.db.users.find({}).toArray();
    await g.db.users.deleteMany({});
    t.is(await g.db.users.countDocuments({}), 0);

    // What a victim's browser sends when a form on another site auto-submits:
    // a urlencoded body and the foreign origin, but no CSRF token
    const res = await g.request
        .post('/admin/setup_action')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/csrf.html')
        .set('Sec-Fetch-Site', 'cross-site')
        .type('form')
        .send({
            usersName: 'Attacker',
            userEmail: attackerEmail,
            userPassword: 'attacker-password'
        });

    const created = await g.db.users.countDocuments({ userEmail: attackerEmail });
    t.is(created, 0, `CSRF: forged request created an admin account (HTTP ${res.status})`);
});
