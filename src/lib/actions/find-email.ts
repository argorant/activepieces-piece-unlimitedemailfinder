import { createAction, Property } from '@activepieces/pieces-framework';
import { pieceAuth } from '../auth';
import { api, apiKeyOf, isRecord } from '../common/client';
import { nameFormatOf, readPerson } from '../common/input';
import { pieceProps } from '../common/props';

export const findEmailAction = createAction({
  auth: pieceAuth,
  name: 'find_email',
  classification: 'READ',
  audience: 'both',
  aiMetadata: {
    description:
      'Finds the work email of one person from the name and the company domain. Returns email (null when nothing was found), status (found, catch_all, not_found), confidence from 0 to 100, pattern (the address format of the company, like first.last), domain and has_email. Use for one person at a time; for many people use Find List.',
    idempotent: true,
  },
  displayName: 'Find Email',
  description: 'Find the work email of one person from the name and the company domain. Returns the email, a status and a confidence.',
  props: {
    name_format: pieceProps.nameFormat(),
    first_name: Property.ShortText({
      displayName: 'First Name',
      description: 'The first name of the person, e.g. Maya. Used with First and Last Name.',
      required: false,
    }),
    last_name: Property.ShortText({
      displayName: 'Last Name',
      description: 'The last name of the person, e.g. Chen. Accents and names like van der Berg are fine.',
      required: false,
    }),
    full_name: Property.ShortText({
      displayName: 'Full Name',
      description: 'The whole name of the person, e.g. Maya Chen. Used with Full Name. Titles like Dr. are dropped.',
      required: false,
    }),
    domain: Property.ShortText({
      displayName: 'Company Domain',
      description: 'The company domain, e.g. amazon.com. A website link or any address at the company works too.',
      required: true,
    }),
  },
  async run(context) {
    const read = readPerson(nameFormatOf(context.propsValue.name_format), {
      firstName: context.propsValue.first_name,
      lastName: context.propsValue.last_name,
      fullName: context.propsValue.full_name,
      domain: context.propsValue.domain,
    });
    if ('missing' in read) {
      throw new Error(`${read.missing}. Each person needs a first and last name (or a full name) and the company domain.`);
    }
    const data = await api.request({ apiKey: apiKeyOf(context.auth), method: 'POST', path: '/find', body: read.person });
    const answer = isRecord(data) ? data : {};
    const email = typeof answer['email'] === 'string' ? answer['email'] : null;
    return {
      ...read.person,
      email,
      status: String(answer['status'] ?? 'not_found'),
      confidence: typeof answer['confidence'] === 'number' ? answer['confidence'] : null,
      pattern: typeof answer['pattern'] === 'string' ? answer['pattern'] : null,
      domain: typeof answer['domain'] === 'string' ? answer['domain'] : read.person.domain,
      checked: answer['checked'] ?? null,
      has_email: email !== null && email !== '',
    };
  },
});
