import { createAction, Property } from '@activepieces/pieces-framework';
import { pieceAuth } from '../auth';
import { MAX_JOB_ROWS, api, apiKeyOf } from '../common/client';
import { nameFormatOf, readPeople } from '../common/input';
import { pieceProps } from '../common/props';
import { MAX_INLINE_PAGES, clampWait, requests } from '../common/requests';
import { jobRow } from '../common/rows';

export const findListAction = createAction({
  auth: pieceAuth,
  name: 'find_list',
  classification: 'WRITE',
  audience: 'both',
  aiMetadata: {
    description:
      'Starts one job that finds the work emails of many people (up to 100,000). Each person needs first_name and last_name (or full_name) and domain. The same person at the same company is sent once. By default waits up to Max Wait seconds and, when the job is done, returns the job counts plus up to 10,000 result rows (first_name, last_name, domain, email, status, confidence, pattern), optionally filtered by status. If the job is not done by then it returns the job with is_done false; call Get Job and then Get Job Results with the returned id.',
    idempotent: false,
  },
  displayName: 'Find List',
  description:
    'Send many people as one list. Optionally waits until the list is done and returns the results. The same person at the same company is looked up once.',
  props: {
    name_format: pieceProps.nameFormat(),
    people: Property.Array({
      displayName: 'People',
      description:
        'One person per item, or map a list from an earlier step. Items with first_name, last_name, full_name, domain, company_domain or website are read too. Up to 100,000 per list.',
      required: true,
      properties: {
        first_name: Property.ShortText({ displayName: 'First Name', description: 'e.g. Maya', required: false }),
        last_name: Property.ShortText({ displayName: 'Last Name', description: 'e.g. Chen', required: false }),
        full_name: Property.ShortText({ displayName: 'Full Name', description: 'e.g. Maya Chen, used with Full Name', required: false }),
        domain: Property.ShortText({ displayName: 'Company Domain', description: 'e.g. amazon.com', required: false }),
      },
    }),
    name: Property.ShortText({
      displayName: 'List Name',
      description: 'Optional name to find the list again in Unlimited Email Finder, e.g. Trade show leads',
      required: false,
    }),
    wait_for_results: Property.Checkbox({
      displayName: 'Wait for Results',
      description: 'Wait until the list is done and return the results in this step. Turn off to only start the list and use Get Job later.',
      required: false,
      defaultValue: true,
    }),
    max_wait_seconds: Property.Number({
      displayName: 'Max Wait (seconds)',
      description: 'How long to wait before returning the job as it is. Between 5 and 600.',
      required: false,
      defaultValue: 120,
    }),
    statuses: pieceProps.statusFilter(),
  },
  async run(context) {
    const apiKey = apiKeyOf(context.auth);
    const { people, skipped, firstMissing } = readPeople(nameFormatOf(context.propsValue.name_format), context.propsValue.people);
    if (people.length === 0) {
      throw new Error(
        `No people found in the list. Each person needs a first and last name (or a full name) and the company domain.${firstMissing ? ` ${firstMissing}.` : ''}`,
      );
    }
    if (people.length > MAX_JOB_ROWS) {
      throw new Error(`The list has ${people.length.toLocaleString('en-US')} people. One list takes up to 100,000, so split it into smaller lists.`);
    }
    const name = (context.propsValue.name ?? '').trim();
    const body = name === '' ? { people } : { people, name };
    const answer = jobRow(await api.request({ apiKey, method: 'POST', path: '/find/bulk', body }));
    const started = { ...answer, skipped: (answer.skipped ?? 0) + skipped };
    if (context.propsValue.wait_for_results === false) {
      return { ...started, results: [], results_count: 0, has_more_results: false, next_after: null };
    }
    const job = await requests.waitForJob({ apiKey, job: started, maxWaitSeconds: clampWait(context.propsValue.max_wait_seconds) });
    if (!job.is_done) {
      return { ...job, results: [], results_count: 0, has_more_results: false, next_after: null };
    }
    const collected = await requests.collectResults({
      apiKey,
      jobId: job.id,
      maxPages: MAX_INLINE_PAGES,
      statuses: context.propsValue.statuses ?? [],
    });
    return {
      ...job,
      results: collected.results,
      results_count: collected.count,
      has_more_results: collected.has_more,
      next_after: collected.next_after,
    };
  },
});
