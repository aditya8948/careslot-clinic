const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body || {});
  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: result,
  });
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body || {});
  res.status(200).json({
    success: true,
    message: 'Login successful.',
    data: result,
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  res.status(200).json({
    success: true,
    data: { user },
  });
});

module.exports = {
  register,
  login,
  getMe,
};
