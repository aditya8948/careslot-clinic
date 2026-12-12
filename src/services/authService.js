const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const config = require('../config/env');
const AppError = require('../utils/AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeUser(user) {
  const plain = typeof user.get === 'function' ? user.get({ plain: true }) : user;
  return {
    id: plain.id,
    name: plain.name,
    email: plain.email,
    phone: plain.phone,
    role: plain.role,
    created_at: plain.created_at,
  };
}

function createAuthService({
  UserModel = User,
  jwtLib = jwt,
  bcryptLib = bcrypt,
  jwtConfig = config.jwt,
} = {}) {
  function signToken(user) {
    return jwtLib.sign({ id: user.id, role: user.role }, jwtConfig.secret, {
      expiresIn: jwtConfig.expiresIn,
    });
  }

  async function register({ name, email, password, phone }) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : null;

    if (cleanName.length < 2) {
      throw new AppError('Name must be at least 2 characters long.', 400);
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new AppError('Please provide a valid email address.', 400);
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }

    const existing = await UserModel.findOne({ where: { email: cleanEmail } });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcryptLib.hash(password, 10);
    const created = await UserModel.create({
      name: cleanName,
      email: cleanEmail,
      password_hash: passwordHash,
      phone: cleanPhone || null,
      role: 'patient',
    });

    const user = sanitizeUser(created);
    const token = signToken(user);
    return { user, token };
  }

  async function login({ email, password }) {
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || typeof password !== 'string' || !password) {
      throw new AppError('Email and password are required.', 400);
    }

    const user = await UserModel.findOne({ where: { email: cleanEmail } });
    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await bcryptLib.compare(password, user.password_hash);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    const safeUser = sanitizeUser(user);
    const token = signToken(safeUser);
    return { user: safeUser, token };
  }

  async function getProfile(userId) {
    const user = await UserModel.findByPk(userId);
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    return sanitizeUser(user);
  }

  return {
    register,
    login,
    getProfile,
  };
}

const defaultService = createAuthService();

module.exports = {
  ...defaultService,
  createAuthService,
};
