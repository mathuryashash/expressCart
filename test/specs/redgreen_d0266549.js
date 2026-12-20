const fs = require('fs');
const path = require('path');
const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');
const { getConfig } = require('../../lib/config');

// A successful settings update rewrites these files, so they are put back afterwards
const settingsFiles = [
    path.join(__dirname, '../../config', 'settings.json'),
    path.join(__dirname, '../../config', 'settings-local.json')
];
const originals = new Map();

test.before(async () => {
    await runBefore();

    for(const file of settingsFiles){
        if(fs.existsSync(file)){
            originals.set(file, fs.readFileSync(file));
        }
    }
});

test.after.always(() => {
    for(const [file, contents] of originals){
        fs.writeFileSync(file, contents);
    }
});

test('[Security] A forged cross-site request without a CSRF token cannot change the settings', async t => {
    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    const originalTitle = getConfig().cartTitle;

    // What a form auto-submitted by another site sends: the session cookie, no CSRF token
    const res = await g.request
        .post('/admin/settings/update')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .type('form')
        .send('cartTitle=redgreen+forged+title');

    t.true(res.status >= 400 && res.status < 500, `forged request was accepted with status ${res.status}`);
    t.is(getConfig().cartTitle, originalTitle, 'forged request changed the cart title');
});
