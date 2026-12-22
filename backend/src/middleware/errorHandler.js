const DATABASE_UNAVAILABLE_MESSAGE = 'Služba je dočasne nedostupná. Skúste to prosím o chvíľu.';
const DATABASE_UNAVAILABLE_CODES = new Set(['P1000', 'P1001', 'P1002', 'P1003', 'P1008', 'P1010', 'P1017', 'P2024']);

// Wrong credentials, unreachable server or exhausted pool – not the fault of the request.
function isDatabaseUnavailableError(err) {
  return Boolean(err) && (
    err.name === 'PrismaClientInitializationError' ||
    DATABASE_UNAVAILABLE_CODES.has(err.code)
  );
}

// Responds without exposing internal (database) error details to the client.
function sendServerError(res, err, fallbackMessage) {
  if (isDatabaseUnavailableError(err)) {
    return res.status(503).json({ message: DATABASE_UNAVAILABLE_MESSAGE });
  }
  return res.status(500).json({ message: fallbackMessage });
}

function notFoundHandler(req, res) {
  return res.status(404).json({ message: 'Endpoint neexistuje' });
}

function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  let message = err.message || 'Interná chyba servera';

  // Better response for CSRF errors (e.g. from iPhones/private mode)
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ 
      message: 'Platnosť relácie vypršala alebo bol zistený problém so zabezpečením (CSRF). Skúste stránku obnoviť (F5) alebo povoliť cookies.' 
    });
  }

  if (status >= 500) {
    console.error('[CRITICAL SERVER ERROR]', err);
    if (isDatabaseUnavailableError(err)) {
      return res.status(503).json({ message: DATABASE_UNAVAILABLE_MESSAGE });
    }
    // Errors without an explicit status are unexpected – keep their details in the log only
    if (!err.status && process.env.NODE_ENV === 'production') {
      message = 'Interná chyba servera';
    }
    // In dev mode, provide at least the error type
    if (process.env.NODE_ENV !== 'production') {
      message = `${message} (Details: ${err.name} - ${err.message})`;
    }
  }
  return res.status(status).json({ message });
}

module.exports = {
  isDatabaseUnavailableError,
  sendServerError,
  notFoundHandler,
  errorHandler
};