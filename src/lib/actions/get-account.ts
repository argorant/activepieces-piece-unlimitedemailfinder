import { createAction } from '@activepieces/pieces-framework';
import { pieceAuth } from '../auth';
import { api, apiKeyOf, isRecord } from '../common/client';

export const getAccountAction = createAction({
  auth: pieceAuth,
  name: 'get_account',
  classification: 'READ',
  audience: 'both',
  aiMetadata: {
    description:
      'Returns the Unlimited Email Finder plan and its speed per minute (plan, limits.finds_per_minute, usage.this_minute). Every plan is unlimited; plans differ only in speed.',
    idempotent: true,
  },
  displayName: 'Get Account',
  description: 'Get your plan and its speed per minute. Every plan is unlimited; plans differ only in speed.',
  props: {},
  async run(context) {
    const data = await api.request({ apiKey: apiKeyOf(context.auth), method: 'GET', path: '/account' });
    return isRecord(data) ? data : {};
  },
});
