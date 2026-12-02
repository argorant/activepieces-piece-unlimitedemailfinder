import { createCustomApiCallAction } from '@activepieces/pieces-common';
import { pieceAuth } from '../auth';
import { BASE_URL, apiKeyOf, authHeaders } from '../common/client';

export const customApiCallAction = createCustomApiCallAction({
  auth: pieceAuth,
  baseUrl: () => BASE_URL,
  authMapping: async (auth) => authHeaders(apiKeyOf(auth)),
});
