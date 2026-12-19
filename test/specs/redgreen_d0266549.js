const fs = require('fs');
const path = require('path');
const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

// The settings files are intercepted rather than written, so that a forged
// request which gets through cannot change the real configuration.
const settingsFiles = ['settings.json', 'settings-local.json']
    .map((name) => path.resolve(__dirname, '../../config', name));
const originalWriteFileSync = fs.writeFileSync;
let settingsWrites = [];

test.before(async () => {
    await runBefore();

    fs.writeFileSync = (file, data, ...args) => {
        if(typeof file === 'string' && settingsFiles.includes(path.resolve(file))){
            settingsWrites.push({ file, data: String(data) });
            return;
        }
        originalWriteFileSync.call(fs, file, data, ...args);
    };
});

test.after.always(() => {
    fs.writeFileSync = originalWriteFileSync;
});

test('[Security] Settings update must reject a request without a CSRF token', async t => {
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    // Guard against passing only because the admin was never logged in
    t.is(login.status, 200);

    // What a form on another site would submit: the admin's cookies ride
    // along, but the attacker cannot read or send the CSRF token
    settingsWrites = [];
    const forged = await g.request
        .post('/admin/settings/update')
        .set('Origin', 'http://attacker.example')
        .set('Referer', 'http://attacker.example/csrf.html')
        .type('form')
        .send({ cartTitle: 'redgreen_d0266549 forged title' });

    t.is(settingsWrites.length, 0, 'CSRF: a forged cross-site request rewrote the shop settings');
    t.is(forged.status, 403, 'CSRF: a request without a token was not rejected');

    // The admin's own request, carrying the token, must still work
    settingsWrites = [];
    const genuine = await g.request
        .post('/admin/settings/update')
        .set('csrf-token', g.csrf)
        .type('form')
        .send({ cartTitle: 'redgreen_d0266549 genuine title' });

    t.is(genuine.status, 200);
    t.true(settingsWrites.length > 0);
});
