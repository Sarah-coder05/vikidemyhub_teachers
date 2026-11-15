import { Suspense } from "react";
import { logOut } from "@/app/(auth)/actions";
import { getCurrentTeacher } from "@/lib/auth/dal";

export default function DashboardPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Welcome />
      </Suspense>
      <form action={logOut}>
        <button type="submit">Log out</button>
      </form>
    </main>
  );
}

async function Welcome() {
  const teacher = await getCurrentTeacher("/dashboard");
  const name = teacher.full_name || teacher.email;
  return (
    <>
      <h1>Welcome, {name}</h1>
      <p>Plan: {teacher.plan}</p>
    </>
  );
}
