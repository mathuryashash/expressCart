// SIMULATED MISTAKE: intentional flaw for the demo.
// This route is not mounted anywhere and is not real code.
// It joins req.query input into a file path with no checks on purpose.
const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();

router.get('/sim-download', (req, res) => {
  const requested = String(req.query.file || '');
  const filePath = path.join(__dirname, '..', requested);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.status(404).send('not found');
      return;
    }
    res.send(data);
  });
});

module.exports = router;
