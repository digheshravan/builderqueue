import { redirect } from "next/navigation";

// The app opens on the dashboard; signed-out visitors are sent to sign in from there.
export default function Home() {
  redirect("/dashboard");
}
