export function notFound(req, res, next) {
  res.status(404).json({ error: 'The requested resource was not found.' });
}
export function errorHandler(err, req, res, next) {
  console.error(err);
  const status = Number(err.status) || 500;
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
}
