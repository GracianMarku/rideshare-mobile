import { AsyncLocalStorage } from "node:async_hooks";

export const authOptions = {};
export const sessions = new AsyncLocalStorage();

export async function getServerSession() {
  const id = sessions.getStore();
  return id ? { user: { id } } : null;
}
