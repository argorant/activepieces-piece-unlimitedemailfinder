import { createPiece, PieceCategory } from '@activepieces/pieces-framework';
import { pieceAuth } from './lib/auth';
import { findEmailAction } from './lib/actions/find-email';
import { findListAction } from './lib/actions/find-list';
import { getJobAction } from './lib/actions/get-job';
import { getJobResultsAction } from './lib/actions/get-job-results';
import { getAccountAction } from './lib/actions/get-account';
import { customApiCallAction } from './lib/actions/custom-api-call';

export const unlimitedEmailFinder = createPiece({
  displayName: 'Unlimited Email Finder',
  description: 'Find a work email from a name and a company domain, one person or a whole list. Every plan is unlimited; plans differ only in speed.',
  auth: pieceAuth,
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://unlimitedemailfinder.com/icon.svg',
  authors: ['Unlimited'],
  categories: [PieceCategory.MARKETING, PieceCategory.SALES_AND_CRM],
  actions: [findEmailAction, findListAction, getJobAction, getJobResultsAction, getAccountAction, customApiCallAction],
  triggers: [],
});
