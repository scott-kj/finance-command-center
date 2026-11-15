import { describe, expect, it } from 'vitest';
import { CREATE_SCHEMAS, PATCH_SCHEMAS, TABLES } from '@/domain/record-schemas';

describe('record validation after Zod upgrade', () => {
  it.each(TABLES)('%s PATCH leaves omitted fields untouched and strips unknown columns', (table) => {
    expect(PATCH_SCHEMAS[table].parse({})).toEqual({});
    expect(PATCH_SCHEMAS[table].parse({ id: 'cannot-change-id', unsupportedColumn: true })).toEqual({});
  });

  it('a property name edit cannot reset its loan, rent, mortgage, or status', () => {
    expect(PATCH_SCHEMAS.properties.parse({ name: '  Example home  ' })).toEqual({ name: 'Example home' });
    expect(PATCH_SCHEMAS.properties.parse({ monthlyRent: '9500' })).toEqual({ monthlyRent: 9500 });
    const invalid = PATCH_SCHEMAS.properties.safeParse({ monthlyRent: -1 });
    expect(invalid.success).toBe(false);
    if (!invalid.success) expect(invalid.error.issues.some((issue) => issue.path[0] === 'monthlyRent')).toBe(true);
  });

  it('creates still populate defaults and validate non-finite money', () => {
    expect(CREATE_SCHEMAS.properties.parse({ name: 'Example home', unitNumber: '9001', marketValue: 1250000 })).toMatchObject({ status: 'Rented', monthlyRent: 0, monthlyMortgage: 0, outstandingLoan: 0 });
    expect(CREATE_SCHEMAS.properties.safeParse({ name: 'Example home', unitNumber: '9001', marketValue: Infinity }).success).toBe(false);
  });
});
