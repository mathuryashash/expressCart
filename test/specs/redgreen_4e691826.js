const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');
const moment = require('moment');

// javascript:S4502 - POST /admin/settings/discount/update changes data using
// only the admin's session cookie, without checking a CSRF token.

const createdIds = [];

const insertDiscount = async (code) => {
    const result = await g.db.discounts.insertOne({
        code,
        type: 'amount',
        value: 10,
        start: moment().add(1, 'days').toDate(),
        end: moment().add(7, 'days').toDate()
    });
    createdIds.push(result.insertedId);
    return result.insertedId;
};

const updateBody = (discountId, code) => {
    return {
        discountId: discountId.toString(),
        code,
        type: 'percent',
        value: '100',
        start: moment().add(1, 'days').format('DD/MM/YYYY HH:mm'),
        end: moment().add(7, 'days').format('DD/MM/YYYY HH:mm')
    };
};

test.before(async () => {
    await runBefore();

    // Log in as admin, as the victim's browser would be
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);
});

test.after.always(async () => {
    for(const id of createdIds){
        await g.db.discounts.deleteOne({ _id: id });
    }
});

test('[Fail] Cross-site discount update without a CSRF token is rejected', async t => {
    const id = await insertDiscount('csrf_target_code');

    // What a form on another site can send: a urlencoded POST carrying the
    // admin's cookies, with no CSRF token and no custom headers
    const res = await g.request
        .post('/admin/settings/discount/update')
        .set('Origin', 'https://attacker.example')
        .type('form')
        .send(updateBody(id, 'csrf_attacker_code'));

    const discount = await g.db.discounts.findOne({ _id: id });
    t.is(discount.code, 'csrf_target_code', 'forged request changed the discount code');
    t.is(discount.type, 'amount', 'forged request changed the discount type');
    t.is(discount.value, 10, 'forged request changed the discount value');
    t.is(res.status, 403);
});

test('[Success] Discount update with a valid CSRF token is accepted', async t => {
    const id = await insertDiscount('csrf_legit_code');

    // The admin UI sends the token in the csrf-token header
    const res = await g.request
        .post('/admin/settings/discount/update')
        .set('csrf-token', g.csrf)
        .send(updateBody(id, 'csrf_legit_updated_code'));

    t.is(res.status, 200);
    const discount = await g.db.discounts.findOne({ _id: id });
    t.is(discount.code, 'csrf_legit_updated_code');
});
