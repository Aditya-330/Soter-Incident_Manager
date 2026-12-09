'use strict';

const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const User     = require('../models/User');
const { ROLE_LEVELS } = require('../middleware/auth');

async function findByAnyId(idStr) {
  let doc = await User.findOne({ legacyId: idStr });
  if (doc) return doc;
  if (mongoose.isValidObjectId(idStr)) doc = await User.findById(idStr);
  return doc;
}

function serialize(doc) {
  const obj = doc.toJSON ? doc.toJSON() : doc.toObject();
  obj.id = doc.legacyId || doc._id.toString();
  delete obj._id;
  delete obj.__v;
  delete obj.legacyId;
  delete obj.password; // always strip
  return obj;
}

function buildFilter(q) {
  const filter = {};
  for (const [k, v] of Object.entries(q)) {
    if (k === 'companyId') continue; // never trust client-supplied
    if (v !== '' && v !== undefined) filter[k] = v;
  }
  return filter;
}

/**
 * Determine effective company scope from the authenticated JWT.
 * - platform_superadmin: optional query filter, otherwise all companies
 * - everyone else: strictly their own companyId
 */
function getCompanyScope(req) {
  if (req.user.role === 'platform_superadmin') {
    return req.query.companyId || null;
  }
  return req.user.companyId;
}

/**
 * Validate that a requested role assignment is allowed for the requesting user.
 * Prevents privilege escalation.
 */
function validateRoleAssignment(requestedRole, actorRole) {
  if (!requestedRole) return true;

  const actorLevel = ROLE_LEVELS[actorRole] || 0;

  // Nobody can assign platform_superadmin via this route
  if (requestedRole === 'platform_superadmin') return false;

  // Only platform_superadmin can assign company_admin
  if (requestedRole === 'company_admin' && actorLevel < ROLE_LEVELS['platform_superadmin']) return false;

  // Only company_admin and above can assign superadmin/teamadmin
  if (['superadmin', 'teamadmin'].includes(requestedRole) && actorLevel < ROLE_LEVELS['company_admin']) return false;

  return true;
}

// GET /users?key=value (company-scoped)
async function listUsers(req, res, next) {
  try {
    const companyScope = getCompanyScope(req);
    const filter = buildFilter(req.query);
    if (companyScope) filter.companyId = companyScope;

    const docs = await User.find(filter).lean();
    res.json(docs.map((d) => {
      const obj = { ...d };
      obj.id = obj.legacyId || obj._id.toString();
      delete obj._id; delete obj.__v; delete obj.legacyId; delete obj.password;
      return obj;
    }));
  } catch (err) { next(err); }
}

// GET /users/:id (company-scoped)
async function getUserById(req, res, next) {
  try {
    const doc = await findByAnyId(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: 'User not found.' });

    const companyScope = getCompanyScope(req);
    if (companyScope && doc.companyId !== companyScope) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    res.json(serialize(doc));
  } catch (err) { next(err); }
}

// POST /users — admin-creates a user (only company_admin+ may create users directly)
async function createUser(req, res, next) {
  try {
    const data = { ...req.body };
    if (data.id && !data.legacyId) data.legacyId = data.id;
    delete data.id; delete data._id;

    if (req.user.role !== 'platform_superadmin') {
      data.companyId = req.user.companyId;
    }

    if (data.role && !validateRoleAssignment(data.role, req.user.role)) {
      return res.status(403).json({ success: false, error: 'You do not have permission to assign this role.' });
    }

    const doc = await User.create(data);
    res.status(201).json(serialize(doc));
  } catch (err) { next(err); }
}

// PUT /users/:id — full replace (company-scoped, privilege escalation protection)
async function replaceUser(req, res, next) {
  try {
    const doc = await findByAnyId(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: 'User not found.' });

    const companyScope = getCompanyScope(req);
    if (companyScope && doc.companyId !== companyScope) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const data = { ...req.body };
    delete data._id; delete data.id; delete data.legacyId;
    delete data.companyId;

    if (data.role && !validateRoleAssignment(data.role, req.user.role)) {
      return res.status(403).json({ success: false, error: 'You do not have permission to assign this role.' });
    }

    if (data.password && !data.password.startsWith('$2')) {
      const salt = await bcrypt.genSalt(12);
      data.password = await bcrypt.hash(data.password, salt);
    }

    Object.assign(doc, data);
    doc.legacyId = doc.legacyId; // preserve
    await doc.save({ validateModifiedOnly: true });
    res.json(serialize(doc));
  } catch (err) { next(err); }
}

// PATCH /users/:id — partial update (company-scoped, privilege escalation protection)
async function updateUser(req, res, next) {
  try {
    const doc = await findByAnyId(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: 'User not found.' });

    const companyScope = getCompanyScope(req);
    if (companyScope && doc.companyId !== companyScope) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const actorLevel = ROLE_LEVELS[req.user.role] || 0;
    const isSelf = req.user._id.toString() === doc._id.toString();
    const isAdmin = actorLevel >= ROLE_LEVELS['company_admin'];

    if (!isAdmin && !isSelf) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions.' });
    }

    const data = { ...req.body };
    delete data._id; delete data.id; delete data.legacyId;
    delete data.companyId;

    if (!isAdmin) {
      delete data.role;
      delete data.teamId;
    }

    if (data.role && !validateRoleAssignment(data.role, req.user.role)) {
      return res.status(403).json({ success: false, error: 'You do not have permission to assign this role.' });
    }

    if (data.password && !data.password.startsWith('$2')) {
      const salt = await bcrypt.genSalt(12);
      data.password = await bcrypt.hash(data.password, salt);
    }

    Object.assign(doc, data);
    await doc.save({ validateModifiedOnly: true });
    res.json(serialize(doc));
  } catch (err) { next(err); }
}

// DELETE /users/:id (only company_admin+)
async function deleteUser(req, res, next) {
  try {
    const doc = await findByAnyId(req.params.id);
    if (!doc) return res.status(404).json({ success: false, error: 'User not found.' });

    const companyScope = getCompanyScope(req);
    if (companyScope && doc.companyId !== companyScope) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    if (req.user._id.toString() === doc._id.toString()) {
      return res.status(400).json({ success: false, error: 'You cannot delete your own account.' });
    }

    if (doc.role === 'platform_superadmin') {
      return res.status(403).json({ success: false, error: 'Platform superadmin accounts cannot be deleted via this API.' });
    }

    await doc.deleteOne();
    res.json({});
  } catch (err) { next(err); }
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  replaceUser,
  updateUser,
  deleteUser,
  validateRoleAssignment,
};
