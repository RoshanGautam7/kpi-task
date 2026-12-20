export function sendSuccess(res, data = {}, message = 'Operation successful', status = 200) {
  res.status(status).json({ success: true, message, data });
}

export function sendError(res, { status, code, message, errors = [] }) {
  res.status(status).json({ success: false, message, code, errors, requestId: res.req.id });
}
