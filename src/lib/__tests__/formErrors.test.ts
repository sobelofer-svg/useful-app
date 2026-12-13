import { ValidationError } from '@/db/repositories';

import { GENERAL_ERROR, toFieldErrors } from '../formErrors';

it('keeps errors for rendered fields', () => {
  expect(toFieldErrors(new ValidationError('name', 'is required'), ['name'])).toEqual({
    name: 'Is required',
  });
});

it('routes errors for unrendered fields to the general key', () => {
  const out = toFieldErrors(new ValidationError('sortOrder', 'is invalid'), ['name']);
  expect(Object.keys(out)).toEqual([GENERAL_ERROR]);
});

it('turns unknown errors into a neutral general message', () => {
  expect(toFieldErrors(new Error('disk full'), ['name'])).toEqual({
    [GENERAL_ERROR]: 'Could not save. Please try again.',
  });
});
