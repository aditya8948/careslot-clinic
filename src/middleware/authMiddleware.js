const jwt = require('jsonwebtoken');
const { User } = require('../models');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

function createAuthMiddleware({
  UserModel = User,
  jwtLib = jwt,
  jwtConfig = config.jwt,
} = {}) {
  const authenticate = asyncHandler(async (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError('Authentication required. Please log in.', 401);
    }

    let decoded;
    try {
      decoded = jwtLib.verify(token, jwtConfig.secret);
    } catch (err) {
      throw new AppError('Session expired or invalid token. Please log in again.', 401);
    }

    const user = await UserModel.findByPk(decoded.id, {
      attributes: ['id', 'name', 'email', 'phone', 'role', 'created_at'],
    });
    if (!user) {
      throw new AppError('User account no longer exists.', 401);
    }

    req.user = user.get({ plain: true });
    next();
  });

  const optionalAuthenticate = async (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next();
    }

    try {
      const decoded = jwtLib.verify(token, jwtConfig.secret);
      const user = await UserModel.findByPk(decoded.id, {
        attributes: ['id', 'name', 'email', 'phone', 'role', 'created_at'],
      });
      if (user) {
        req.user = user.get({ plain: true });
      }
    } catch (err) {
      // Public routes continue unauthenticated if an optional token is stale.
    }
    return next();
  };

  function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return next(new AppError('You do not have permission to perform this action.', 403));
      }
      return next();
    };
  }

  return {
    authenticate,
    optionalAuthenticate,
    authorizeRoles,
  };
}

const defaultMiddleware = createAuthMiddleware();

module.exports = {
  ...defaultMiddleware,
  createAuthMiddleware,
};
