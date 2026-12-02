import { signIn } from "@/auth";
import { brand } from "@/config/brand";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090E18] px-6 text-white">
      <div className="w-full max-w-md space-y-8">
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-indigo-400">
            {brand.name}
          </p>

          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome back
          </h1>

          <p className="text-sm text-slate-400">
            Your next career move starts here.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8">
          <form
            action={async () => {
              "use server";

              await signIn("google", {
                redirectTo: "/dashboard",
              });
            }}
          >
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-200"
            >
              Continue with Google
            </button>
          </form>

          <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
            Sign in to track, analyze, and optimize your
            job search.
          </p>
        </div>

        <p className="text-center text-xs text-slate-600">
          A {brand.organization} product
        </p>
      </div>
    </main>
  );
}