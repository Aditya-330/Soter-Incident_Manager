'use strict';

const mongoose = require('mongoose');
const Company  = require('../models/Company');

/**
 * Resolve a document by _id or legacyId.
 */
async function findByAnyId(Model, idStr) {
  let doc = await Model.findOne({ legacyId: idStr });
  if (doc) return doc;
  if (mongoose.isValidObjectId(idStr)) {
    doc = await Model.findById(idStr);
  }
  return doc;
}

/**
 * Build a Mongoose filter from query params.
 * NOTE: companyId is stripped from user-supplied params and re-injected
 * from the verified JWT inside each handler.
 */
function buildFilter(queryParams) {
  const filter = {};
  for (const [key, value] of Object.entries(queryParams)) {
    if (key === 'companyId') continue; // never trust client-supplied companyId
    if (value === '' || value === undefined) continue;
    filter[key] = value;
  }
  return filter;
}

/**
 * Strip _id / __v / companyId from payload before writing to DB.
 */
function sanitizeBody(body) {
  const cleaned = { ...body };
  delete cleaned._id;
  delete cleaned.__v;
  delete cleaned.companyId;
  if (cleaned.id && !cleaned.legacyId) {
    cleaned.legacyId = cleaned.id;
  }
  delete cleaned.id;
  return cleaned;
}

/**
 * Serialize a Mongoose document back to the shape the frontend expects.
 */
function serialize(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  obj.id = obj.legacyId || obj._id.toString();
  delete obj._id;
  delete obj.__v;
  delete obj.legacyId;
  return obj;
}

function getCompanyScope(req) {
  if (req.user.role === 'platform_superadmin') {
    return req.query.companyId || null;
  }
  return req.user.companyId;
}

function buildScopedFilter(Model, baseFilter, scope) {
  if (!scope) return baseFilter;

  if (Model === Company || Model.modelName === 'Company') {
    return {
      ...baseFilter,
      $or: [
        { _id: mongoose.isValidObjectId(scope) ? new mongoose.Types.ObjectId(scope) : undefined },
        { legacyId: scope },
      ].filter((c) => Object.values(c)[0] !== undefined),
    };
  }

  return { ...baseFilter, companyId: scope };
}

function canAccessCompanyDoc(doc, scope) {
  if (!scope) return true;
  const docId = doc._id ? doc._id.toString() : null;
  const legacyId = doc.legacyId || null;
  return docId === scope || legacyId === scope;
}

function isTenantAllowed(doc, scope) {
  if (!scope) return true;
  return doc.companyId === scope;
}

/**
 * Create MVC controller handlers for a Mongoose Model with tenant isolation.
 */
function createCRUDController(Model) {
  const isCompanyModel = (Model === Company || Model.modelName === 'Company');

  async function listDocs(req, res, next) {
    try {
      const companyScope = getCompanyScope(req);
      const baseFilter   = buildFilter(req.query);
      const filter       = buildScopedFilter(Model, baseFilter, companyScope);

      const docs = await Model.find(filter).lean();
      const result = docs.map((d) => {
        const obj = { ...d };
        obj.id = obj.legacyId || obj._id.toString();
        delete obj._id;
        delete obj.__v;
        delete obj.legacyId;
        return obj;
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  async function getDocById(req, res, next) {
    try {
      const doc = await findByAnyId(Model, req.params.id);
      if (!doc) return res.status(404).json({ success: false, error: 'Not found.' });

      const companyScope = getCompanyScope(req);
      if (isCompanyModel) {
        if (!canAccessCompanyDoc(doc, companyScope)) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      } else if (!isTenantAllowed(doc, companyScope)) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }

      res.json(serialize(doc));
    } catch (err) {
      next(err);
    }
  }

  async function createDoc(req, res, next) {
    try {
      const data = sanitizeBody(req.body);

      if (req.user.role !== 'platform_superadmin') {
        data.companyId = req.user.companyId;
      } else if (req.body.companyId && typeof req.body.companyId === 'string') {
        data.companyId = req.body.companyId;
      } else {
        data.companyId = req.user.companyId;
      }

      const doc = await Model.create(data);
      res.status(201).json(serialize(doc));
    } catch (err) {
      next(err);
    }
  }

  async function replaceDoc(req, res, next) {
    try {
      const doc = await findByAnyId(Model, req.params.id);
      if (!doc) return res.status(404).json({ success: false, error: 'Not found.' });

      const companyScope = getCompanyScope(req);
      if (isCompanyModel) {
        if (!canAccessCompanyDoc(doc, companyScope)) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      } else if (!isTenantAllowed(doc, companyScope)) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }

      const data = sanitizeBody(req.body);
      data.legacyId  = doc.legacyId;
      data.companyId = doc.companyId;
      Object.assign(doc, data);
      await doc.save();
      res.json(serialize(doc));
    } catch (err) {
      next(err);
    }
  }

  async function updateDoc(req, res, next) {
    try {
      const doc = await findByAnyId(Model, req.params.id);
      if (!doc) return res.status(404).json({ success: false, error: 'Not found.' });

      const companyScope = getCompanyScope(req);
      if (isCompanyModel) {
        if (!canAccessCompanyDoc(doc, companyScope)) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      } else if (!isTenantAllowed(doc, companyScope)) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }

      const data = sanitizeBody(req.body);
      Object.assign(doc, data);
      await doc.save();
      res.json(serialize(doc));
    } catch (err) {
      next(err);
    }
  }

  async function deleteDoc(req, res, next) {
    try {
      const doc = await findByAnyId(Model, req.params.id);
      if (!doc) return res.status(404).json({ success: false, error: 'Not found.' });

      const companyScope = getCompanyScope(req);
      if (isCompanyModel) {
        if (!canAccessCompanyDoc(doc, companyScope)) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      } else if (!isTenantAllowed(doc, companyScope)) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }

      await doc.deleteOne();
      res.json({});
    } catch (err) {
      next(err);
    }
  }

  return {
    listDocs,
    getDocById,
    createDoc,
    replaceDoc,
    updateDoc,
    deleteDoc,
  };
}

module.exports = { createCRUDController, findByAnyId, serialize };
