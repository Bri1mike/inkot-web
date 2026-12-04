import "server-only";
import { cookies } from "next/headers";
import { DEPT_COOKIE, isDept, type Dept } from "./department";

/** The department the visitor is browsing, if they picked one. */
export async function getDept(): Promise<Dept | null> {
  const v = (await cookies()).get(DEPT_COOKIE)?.value;
  return isDept(v) ? v : null;
}
