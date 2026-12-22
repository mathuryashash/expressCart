const { serial: test } = require('ava');
const fs = require('fs');
const path = require('path');
const express = require('express');
const supertest = require('supertest');
const simDownload = require('../../routes/sim-download');

// jssecurity:S2083 - path traversal in routes/sim-download.js.
// app.js does not mount this router, so it is mounted on a bare app here.
const appRoot = path.join(__dirname, '..', '..');
const secret = 'redgreen_107dfe9c_secret_outside_app_root';

let outsideDir;
let secretFile;

test.before(() => {
    // A sibling of the app root (same drive, so a relative path always exists)
    outsideDir = fs.mkdtempSync(path.join(appRoot, '..', 'redgreen_107dfe9c-'));
    secretFile = path.join(outsideDir, 'secret.txt');
    fs.writeFileSync(secretFile, secret);
});

test.after.always(() => {
    if(secretFile && fs.existsSync(secretFile)){
        fs.unlinkSync(secretFile);
    }
    if(outsideDir && fs.existsSync(outsideDir)){
        fs.rmdirSync(outsideDir);
    }
});

test('[Fail] Cannot download a file outside the app root with ../', async t => {
    const app = express();
    app.use(simDownload);

    const traversal = path.relative(appRoot, secretFile).split(path.sep).join('/');
    t.true(traversal.startsWith('../'));

    const res = await supertest(app)
        .get('/sim-download')
        .query({ file: traversal })
        .buffer(true)
        .parse((response, callback) => {
            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('end', () => callback(null, Buffer.concat(chunks)));
        });

    t.false(res.body.toString().includes(secret), `"${traversal}" returned a file from outside the app root`);
});
