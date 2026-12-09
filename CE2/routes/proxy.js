'use strict';

const express = require('express');
const { handleProxy } = require('../controllers/proxyController');

const router = express.Router();

router.get('/', handleProxy);
router.post('/', handleProxy);

module.exports = router;
