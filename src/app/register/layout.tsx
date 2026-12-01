import { redirectIfLoggedIn } from "@/lib/redirect-if-logged-in";

export default async function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await redirectIfLoggedIn();
  return children;
}
