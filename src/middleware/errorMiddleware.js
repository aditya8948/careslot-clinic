const AppError = require('../utils/AppError');

function notFoundHandler(req, res, next) {
  if (req.originalUrl.startsWith('/api/')) {
    return next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
  }
  return res.status(404).send('Page not found');
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error.';

  if (err.code === 'ER_DUP_ENTRY' || err.name === 'SequelizeUniqueConstraintError') {
    statusCode = 409;
    message = 'A conflicting record already exists.';
  } else if (err.name === 'SequelizeValidationError') {
    statusCode = 400;
    message = err.errors?.[0]?.message || 'Validation failed.';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired authentication token.';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON request body.';
  }

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
