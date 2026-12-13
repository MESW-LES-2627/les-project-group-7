import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * For the login and registration pages (#187): a person who is already in has no use for them, so they go
 * to the home page. A session that cannot be read (the database is down) shows the page, as the header does.
 */
export async function redirectIfLoggedIn(): Promise<void> {
  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);

  if (session) redirect("/");
}
