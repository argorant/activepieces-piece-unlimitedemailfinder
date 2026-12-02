import { createAction, Property } from '@activepieces/pieces-framework';
import { pieceAuth } from '../auth';
import { apiKeyOf, requireText } from '../common/client';
import { pieceProps } from '../common/props';
import { MAX_INLINE_PAGES, requests } from '../common/requests';

export const getJobResultsAction = createAction({
  auth: pieceAuth,
  name: 'get_job_results',
  classification: 'READ',
  audience: 'both',
  aiMetadata: {
    description:
      'Returns result rows of a job, one page of up to 1,000 rows or up to 10,000 rows when Read Several Pages is on, optionally filtered by status. Pass next_after from the previous output as Start After Row to continue. Rows not done yet have status pending.',
    idempotent: true,
  },
  displayName: 'Get Job Results',
  description: 'Get the result rows of a list, one page of 1,000 or up to 10,000 rows at once. Rows not done yet have status pending.',
  props: {
    job_id: pieceProps.jobId(),
    all_pages: Property.Checkbox({
      displayName: 'Read Several Pages',
      description: 'Read pages until the end of the list, up to 10,000 rows in one step. Off returns a single page of up to 1,000 rows.',
      required: false,
      defaultValue: false,
    }),
    after: Property.Number({
      displayName: 'Start After Row',
      description: 'Leave empty to start at the beginning. To continue, use next_after from the previous output.',
      required: false,
    }),
    statuses: pieceProps.statusFilter(),
  },
  async run(context) {
    const after = typeof context.propsValue.after === 'number' ? context.propsValue.after : undefined;
    return requests.collectResults({
      apiKey: apiKeyOf(context.auth),
      jobId: requireText({ value: context.propsValue.job_id, label: 'Job ID' }),
      after,
      maxPages: context.propsValue.all_pages === true ? MAX_INLINE_PAGES : 1,
      statuses: context.propsValue.statuses ?? [],
    });
  },
});
