// SIMULATED MISTAKE: intentional flaw for the demo.
// This route is not mounted anywhere and is not real code.
// It serves a file named by req.query, limited to paths inside the app root.
const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const appRoot = path.resolve(__dirname, '..');

router.get('/sim-download', (req, res) => {
  const requested = String(req.query.file || '');
  const filePath = path.join(appRoot, requested);
  if(!filePath.startsWith(appRoot + path.sep)){
    res.status(404).send('not found');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if(err){
      res.status(404).send('not found');
      return;
    }
    res.send(data);
  });
});

module.exports = router;
