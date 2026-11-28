function errorHandler(error, _req, res, _next) {
  if (!error.status || error.status >= 500) {
    console.error(error)
  }
  res.status(error.status || 500).json({
    error: error.status ? error.message : 'Server error',
  })
}

module.exports = errorHandler
