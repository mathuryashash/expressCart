const {
    serial: test
} = require('ava');
const {
    runBefore,
    g
} = require('../helper');

const discountCode = 'REDGREEN_490c7d66';
let discountId;

test.before(async () => {
    await runBefore();

    // A discount owned by this test, so no seeded data is touched
    const discount = await g.db.discounts.insertOne({
        code: discountCode,
        type: 'amount',
        value: 1,
        start: new Date(Date.now() + 86400000),
        end: new Date(Date.now() + 172800000)
    });
    discountId = discount.insertedId;
});

test.after.always(async () => {
    if(discountId){
        await g.db.discounts.deleteOne({ _id: discountId });
    }
});

test('[Security] Deleting a discount code requires a CSRF token', async t => {
    // Admin browser session, authenticated by cookie only
    await g.request
        .post('/admin/login_action')
        .send({
            email: g.users[0].userEmail,
            password: 'test'
        })
        .expect(200);

    // Forged request: rides the admin's cookies but carries no CSRF token
    const forged = await g.request
        .delete('/admin/settings/discount/delete')
        .set('Origin', 'https://attacker.example')
        .send({ discountId: String(discountId) });

    t.is(forged.status, 403, 'request without a CSRF token must be rejected');
    t.is(await g.db.discounts.countDocuments({ _id: discountId }), 1, 'discount must not be deleted by a request without a CSRF token');

    // Control: the legitimate request with a token still works
    const legitimate = await g.request
        .delete('/admin/settings/discount/delete')
        .set('csrf-token', g.csrf)
        .send({ discountId: String(discountId) });

    t.is(legitimate.status, 200);
    t.is(await g.db.discounts.countDocuments({ _id: discountId }), 0);
});
