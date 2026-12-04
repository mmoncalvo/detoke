import { describe, expect, it } from 'vitest';
import { accountFormSchema, customerRegisterFormSchema } from '../shared/schemas.js';

const issues = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((result.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]));

describe('sign-up password confirmation', () => {
  it('accepts matching passwords', () => {
    expect(accountFormSchema.safeParse({ name: 'Ana', email: 'ana@detoke.test', password: '12345678', confirmPassword: '12345678' }).success).toBe(true);
  });

  it('flags a mismatch even while other fields have errors', () => {
    const result = accountFormSchema.safeParse({ name: '', email: 'x', password: '12345678', confirmPassword: '1234' });
    expect(issues(result).confirmPassword).toBe('Las contraseñas no coinciden');
  });

  it('asks to repeat the password when it is empty', () => {
    const result = customerRegisterFormSchema.safeParse({ name: 'Ana', email: 'ana@detoke.test', password: '12345678', confirmPassword: '', phone: '' });
    expect(issues(result).confirmPassword).toBe('Repetí la contraseña');
  });
});
