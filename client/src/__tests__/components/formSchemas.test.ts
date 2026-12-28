import { zodResolver } from '@hookform/resolvers/zod';
import { departmentSchema, employeeFormSchema } from '@/admin/utils/validation';
import { makeLoginFormSchema } from '@/components/login/loginSchema';

/** What the forms show and send. Recorded on zod 3.25 before the move to zod 4 (WP-31a). */
type Parsed = { success: boolean; data?: unknown; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } };
/** The first message of each field, which is what a form shows. */
const shown = (r: Parsed) => {
  const out: Record<string, string> = {};
  for (const i of r.error?.issues ?? []) out[i.path.join('.')] ??= i.message;
  return out;
};

const employee = {
  firstName: 'Ada', lastName: 'L', email: 'ada@messign.com', departmentId: 'd', role: 'member', startDate: '2026-01-01', jobTitle: 'Dev',
};

describe('employee form', () => {
  it('fills the same defaults', () => {
    expect(employeeFormSchema.parse(employee)).toStrictEqual({
      ...employee, level: 1, xp: 0, initialBadges: [], tags: [], status: 'offline', welcomeEmail: true, socialLinks: {},
    });
  });

  it('shows the same messages', () => {
    const empty = { ...employee, firstName: '', lastName: '', email: '', departmentId: '', startDate: '', jobTitle: '' };
    expect(shown(employeeFormSchema.safeParse(empty))).toEqual({
      firstName: 'First name is required', lastName: 'Last name is required', email: 'Invalid email',
      departmentId: 'Department is required', startDate: 'Start date is required', jobTitle: 'Job title is required',
    });
    expect(shown(employeeFormSchema.safeParse({ ...employee, firstName: 'a'.repeat(101), lastName: 'a'.repeat(101), jobTitle: 'a'.repeat(201) }))).toEqual({
      firstName: 'String must contain at most 100 character(s)',
      lastName: 'String must contain at most 100 character(s)',
      jobTitle: 'String must contain at most 200 character(s)',
    });
  });

  it('takes an empty avatar or an address, and keeps the address as typed', () => {
    for (const avatar of ['', 'https://a.example/x.png', ' https://a.example/x.png ']) {
      expect(employeeFormSchema.parse({ ...employee, avatar }).avatar).toBe(avatar);
    }
    expect(employeeFormSchema.safeParse({ ...employee, avatar: 'a.png' }).success).toBe(false);
  });

  it('a department has room for 20 by default', () => {
    expect(departmentSchema.parse({ name: 'x' }).capacity).toBe(20);
  });
});

describe('login form', () => {
  const login = (email: string, surface: 'workspace' | 'all' = 'all') =>
    makeLoginFormSchema(surface).safeParse({ email, password: 'pw', rememberMe: false });

  it('trims the address', () => {
    expect((login('  ada@messign.com ').data as { email: string }).email).toBe('ada@messign.com');
  });

  it('shows one message at a time', () => {
    expect(login('').error?.issues.map((i) => i.message)).toEqual(['Email is required']);
    expect(login('nope', 'workspace').error?.issues.map((i) => i.message)).toContain('Enter a valid email');
    expect(shown(login('a@other.com', 'workspace'))).toEqual({ email: 'Only Messign company accounts (@messign.com) can sign in.' });
  });
});

/** The way the screens use a schema: react-hook-form gets the parsed values, or one message for each field. */
describe('through the form resolver', () => {
  const resolve = (values: unknown) =>
    zodResolver(employeeFormSchema)(values as never, undefined, { fields: {}, shouldUseNativeValidation: false });

  it('hands over the values with their defaults', async () => {
    const r = await resolve(employee);
    expect(r.errors).toEqual({});
    expect(r.values).toMatchObject({ ...employee, level: 1, welcomeEmail: true, socialLinks: {} });
  });

  it('puts the message on its field', async () => {
    const r = await resolve({ ...employee, firstName: '', departmentId: '' });
    expect(r.values).toEqual({});
    expect(r.errors).toMatchObject({ firstName: { message: 'First name is required' }, departmentId: { message: 'Department is required' } });
  });
});
