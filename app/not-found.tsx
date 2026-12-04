import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-6 text-center">
      <div className="grid-lines absolute inset-0" aria-hidden />
      <div className="relative">
        <Logo className="mb-10" />
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-4 text-[clamp(3rem,10vw,7rem)] font-medium leading-none tracking-tightest text-gradient">Off the map.</h1>
        <p className="mx-auto mt-5 max-w-md text-fg-dim">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
        <div className="mt-9 flex justify-center gap-3"><ButtonLink href="/">Back to home</ButtonLink><ButtonLink href="/dashboard" variant="secondary">Open dashboard</ButtonLink></div>
      </div>
    </div>
  );
}
