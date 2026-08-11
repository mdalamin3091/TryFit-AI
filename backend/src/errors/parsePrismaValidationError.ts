// Turn Prisma's prose validation message into a short field-level summary.
const parsePrismaValidationError = (errorMessage: string): string => {
  const missingFieldsRegex = /Argument `(.+?)` is missing\./g;
  let match: RegExpExecArray | null;
  const missingFields: string[] = [];

  while ((match = missingFieldsRegex.exec(errorMessage)) !== null) {
    missingFields.push(match[1] as string);
  }

  const invalidValueRegex =
    /Argument `(.+?)`: Invalid value provided. Expected (.+), provided (.+)\./g;
  const invalidValues: string[] = [];

  while ((match = invalidValueRegex.exec(errorMessage)) !== null) {
    invalidValues.push(`${match[1]}: Expected ${match[2]}, provided ${match[3]}`);
  }

  const missingFieldsMessage = missingFields.length
    ? `Missing fields: ${missingFields.join(', ')}`
    : '';
  const invalidValuesMessage = invalidValues.length
    ? `Invalid values: ${invalidValues.join('; ')}`
    : '';

  return `${missingFieldsMessage}${
    missingFieldsMessage && invalidValuesMessage ? '; ' : ''
  }${invalidValuesMessage}`;
};

export default parsePrismaValidationError;
