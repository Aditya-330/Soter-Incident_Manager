'use strict';

const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const userController = require('../controllers/userController');

const router = express.Router();

// All routes require JWT authentication
router.use(authenticate);

router.get('/', userController.listUsers);
router.get('/:id', userController.getUserById);
router.post('/', requireRole('company_admin'), userController.createUser);
router.put('/:id', requireRole('company_admin'), userController.replaceUser);
router.patch('/:id', userController.updateUser);
router.delete('/:id', requireRole('company_admin'), userController.deleteUser);

module.exports = router;
