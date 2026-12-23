import { expect, it } from 'vitest';
import { isSecretField } from './index';

it('keeps revealed passwords private alongside other secrets', () => {
  expect(isSecretField('password', null)).toBe(true);
  for (const token of ['current-password', 'new-password', 'section-signin CURRENT-password webauthn', 'one-time-code', 'section-pay cc-number']) {
    expect(isSecretField('text', token)).toBe(true);
  }
  expect(isSecretField('text', 'username')).toBe(false);
});
