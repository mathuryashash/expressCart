const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');
const moment = require('moment');

const discountCode = 'redgreen_490c7d66';
let discountId;

test.before(async () => {
    await runBefore();

    const discount = await g.db.discounts.insertOne({
        code: discountCode,
        type: 'amount',
        value: 10,
        start: moment().add(1, 'days').toDate(),
        end: moment().add(7, 'days').toDate()
    });
    discountId = discount.insertedId;
});

test.after.always(async () => {
    if(!g.db.discounts){
        return;
    }
    await g.db.discounts.deleteMany({ code: discountCode });
});

test('[Security] A request without a CSRF token cannot delete a discount code', async t => {
    // The victim is a logged in admin
    const login = await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        });
    t.is(login.status, 200);

    // Carries the admin's session cookie, but no CSRF token and no API key
    const res = await g.request
        .delete('/admin/settings/discount/delete')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/')
        .send({ discountId: discountId.toString() });

    const remaining = await g.db.discounts.countDocuments({ _id: discountId });

    t.is(res.status, 403, `request without a CSRF token got status ${res.status}`);
    t.is(remaining, 1, 'request without a CSRF token deleted the discount code');
});
