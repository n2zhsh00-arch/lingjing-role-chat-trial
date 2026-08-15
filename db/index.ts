import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";
import { getDatabase } from "../lib/database";

export function getDb() {
  return drizzle(getDatabase(), { schema });
}
