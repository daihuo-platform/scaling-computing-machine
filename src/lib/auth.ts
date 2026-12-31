import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, sessions, users } from "@/db";

export { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "dh_session";
const SESSION_DAYS = 30;

export function createSessionToken(userId: number): { token: string; expiresAt: Date } {
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  db.insert(sessions).values({ id: token, userId, expiresAt }).run();
  return { token, expiresAt };
}

export function destroySessionToken(token: string) {
  db.delete(sessions).where(eq(sessions.id, token)).run();
}

export async function getSessionUser(): Promise<{ id: number; username: string } | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = db
    .select({ id: users.id, username: users.username, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, token))
    .get();
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) {
    destroySessionToken(token);
    return null;
  }
  return { id: row.id, username: row.username };
}

/** 页面级鉴权：未登录跳转 /login */
export async function requireUser(): Promise<{ id: number; username: string }> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
