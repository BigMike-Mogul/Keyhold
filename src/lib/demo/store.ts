import { seedTables } from './data';

/** The demo's in-memory "database". Resets when the app reloads. */
export const db = seedTables();
