'use strict';

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { createCRUDController, findByAnyId, serialize } = require('../controllers/crudController');

function createCRUDRouter(Model) {
  const router = express.Router();
  const controller = createCRUDController(Model);

  // All routes require a valid JWT
  router.use(authenticate);

  router.get('/', controller.listDocs);
  router.get('/:id', controller.getDocById);
  router.post('/', controller.createDoc);
  router.put('/:id', controller.replaceDoc);
  router.patch('/:id', controller.updateDoc);
  router.delete('/:id', controller.deleteDoc);

  return router;
}

module.exports = { createCRUDRouter, findByAnyId, serialize };
