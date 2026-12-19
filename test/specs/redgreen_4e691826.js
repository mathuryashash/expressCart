const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');
const moment = require('moment');

// A discount owned by this test, so seeded data is left alone
const originalCode = 'REDGREEN_4E691826';
const forgedCode = 'REDGREEN_4E691826_FORGED';
let discountId;

test.before(async () => {
    await runBefore();

    const inserted = await g.db.discounts.insertOne({
        code: originalCode,
        type: 'amount',
        value: 5,
        start: moment().add(1, 'days').toDate(),
        end: moment().add(7, 'days').toDate()
    });
    discountId = inserted.insertedId;
});

test.after.always(async () => {
    if(discountId){
        await g.db.discounts.deleteOne({ _id: discountId });
    }
});

test('[Security] Discount update must reject a request without a CSRF token', async t => {
    // The admin (victim) logs in and holds a session cookie
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);

    // Guard: the session is authenticated, so a rejection below is not a login failure
    await g.request
        .get(`/admin/settings/discount/edit/${discountId}`)
        .expect(200);

    // Cross-site form post: the browser attaches the cookies, but the
    // attacker has no CSRF token and no API key
    const res = await g.request
        .post('/admin/settings/discount/update')
        .set('Origin', 'https://attacker.example')
        .set('Referer', 'https://attacker.example/forged.html')
        .type('form')
        .send({
            discountId: discountId.toString(),
            code: forgedCode,
            type: 'percent',
            value: '100',
            start: moment().add(1, 'days').format('DD/MM/YYYY HH:mm'),
            end: moment().add(365, 'days').format('DD/MM/YYYY HH:mm')
        });

    const discount = await g.db.discounts.findOne({ _id: discountId });
    t.is(discount.code, originalCode, 'CSRF: a forged request changed the discount code');
    t.is(discount.value, 5, 'CSRF: a forged request changed the discount value');
    t.is(res.status, 403, 'CSRF: a request without a token was not rejected');
});
