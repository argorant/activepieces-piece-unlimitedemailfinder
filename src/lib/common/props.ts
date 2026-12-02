import { Property } from '@activepieces/pieces-framework';

export const pieceProps = {
  jobId: () =>
    Property.ShortText({
      displayName: 'Job ID',
      description: 'The ID returned by Find List, e.g. `8f2c41d0-5b7e-4c1a-9e3f-2a6d1b0c7e94`.',
      required: true,
    }),
  statusFilter: () =>
    Property.StaticMultiSelectDropdown({
      displayName: 'Only Return These Statuses',
      description: 'Leave empty to return every row. Pick Found to pass on only the people with a work email.',
      required: false,
      options: {
        options: [
          { label: 'Found', value: 'found' },
          { label: 'Catch-All', value: 'catch_all' },
          { label: 'Not Found', value: 'not_found' },
        ],
      },
    }),
  nameFormat: () =>
    Property.StaticDropdown({
      displayName: 'Name Format',
      description: 'How the name of the person comes in. First and Last Name uses two fields, like Maya and Chen. Full Name uses one field, like Maya Chen.',
      required: true,
      defaultValue: 'first_last',
      options: {
        disabled: false,
        options: [
          { label: 'First and Last Name', value: 'first_last' },
          { label: 'Full Name', value: 'full_name' },
        ],
      },
    }),
};
