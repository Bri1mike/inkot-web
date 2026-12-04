// Women / Men departments. The visitor's choice lives in a cookie set by the
// proxy when they open /women or /men, and cleared when they return home.
export type Dept = "women" | "men";
export const DEPT_COOKIE = "inkot_dept";
export const DEPTS: Dept[] = ["women", "men"];
export const DEPT_LABEL: Record<Dept, string> = { women: "Women", men: "Men" };
export const isDept = (v: unknown): v is Dept => v === "women" || v === "men";
