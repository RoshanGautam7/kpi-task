import { sendSuccess } from '../../lib/apiResponse.js';

export function createHealthController(service) {
  return {
    liveness(req, res) {
      sendSuccess(res, service.liveness(), 'Service is running');
    },
    async readiness(req, res) {
      sendSuccess(res, await service.readiness(), 'Service is ready');
    },
  };
}
