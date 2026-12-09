'use strict';

const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/login', authController.login);
router.post('/register-company', authController.registerCompany);
router.post('/signup', authController.signup);
router.post('/rotate-admin-password', authenticate, requireRole('platform_superadmin'), authController.rotateAdminPassword);

module.exports = router;
