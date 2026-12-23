function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (status >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
  }

  const payload = {
    error: status >= 500 && isProd ? 'Internal server error' : err.message || 'Request failed',
  };

  if (!isProd && err.stack && status >= 500) {
    payload.stack = err.stack;
  }

  res.status(status).json(payload);
}

module.exports = { errorHandler };
