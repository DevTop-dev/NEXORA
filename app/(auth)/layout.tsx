import { Logo } from "@/components/logo";
import { DevTopBar } from "@/components/devtop-bar";
import { AuthAside } from "@/components/auth-aside";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        <AuthAside />
        <div className="relative flex flex-col px-5 py-8 sm:px-10">
          <div className="lg:hidden"><Logo /></div>
          <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">{children}</div>
        </div>
      </div>
      <DevTopBar />
    </div>
  );
}
