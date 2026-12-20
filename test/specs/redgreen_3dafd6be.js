const {
    serial: test
} = require('ava');
const nodemailer = require('nodemailer');
const {
    runBefore,
    g
} = require('../helper');

const originalCreateTransport = nodemailer.createTransport;
let sentMail = [];

test.before(async () => {
    await runBefore();

    // Record outgoing mail instead of contacting a real SMTP server
    nodemailer.createTransport = () => {
        return {
            sendMail: (mailOptions, callback) => {
                sentMail.push(mailOptions);
                callback(null, {});
            }
        };
    };
});

test.after.always(() => {
    nodemailer.createTransport = originalCreateTransport;
});

test('[Security] A request without a CSRF token cannot send the test email', async t => {
    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    sentMail = [];

    // What a form auto-submitted by another site sends: the session cookie, no CSRF token
    const res = await g.request
        .post('/admin/testEmail')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .type('form')
        .send('');

    t.is(res.status, 403, `request without a CSRF token got status ${res.status}`);
    t.is(sentMail.length, 0, 'request without a CSRF token sent an email');
});
