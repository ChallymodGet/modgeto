/** Short random ids for records made in the browser during the fixture phase: "ntf-1a2b3c4d". */
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
