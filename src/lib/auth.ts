import { PieceAuth } from '@activepieces/pieces-framework';
import { ApiError, apiKeyOf, api } from './common/client';

export const pieceAuth = PieceAuth.SecretText({
  displayName: 'API Key',
  required: true,
  description:
    'Create a key in Unlimited Email Finder under [API keys](https://app.unlimitedemailfinder.com/api-keys). Keys start with `uf_`. Every plan is unlimited; plans differ only in speed.',
  validate: async ({ auth }) => {
    const apiKey = apiKeyOf(auth);
    if (apiKey === '') {
      return { valid: false, error: 'Enter your Unlimited Email Finder API key.' };
    }
    try {
      await api.request({ apiKey, method: 'GET', path: '/account' });
      return { valid: true };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return { valid: false, error: 'This API key is wrong or was revoked. Copy the full key from Unlimited Email Finder under API keys.' };
      }
      return { valid: false, error: `Could not reach Unlimited Email Finder to check the key. ${error instanceof Error ? error.message : String(error)}` };
    }
  },
});
