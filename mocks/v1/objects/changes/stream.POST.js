// The mock server has no WebSocket, so it answers like a server without the change stream and
// the console keeps the alarm-driven status sync.
export default function createObjectChangeStream(req, res) {
  res.statusCode = 404
  return { reason: 'No object change stream in mocks' }
}
