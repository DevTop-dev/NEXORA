"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Play } from "lucide-react";
import { ButtonLink, Button } from "@/components/ui";
import { SplitText } from "@/components/reveal";
import { ProductPreview } from "@/components/marketing/product-preview";
import { useDemo } from "@/components/marketing/marketing-shell";

export function Hero() {
  const demo = useDemo();
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: stage, offset: ["start 0.95", "start 0.2"] });
  const rotate = useTransform(scrollYProgress, [0, 1], [16, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [40, 0]);

  return (
    <section id="top" className="relative overflow-hidden pt-32 sm:pt-40">
      {/* lighting */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="grid-lines absolute inset-0" />
        <div className="absolute left-1/2 top-[-18%] h-[720px] w-[1100px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.13),rgba(255,255,255,0.03)_55%,transparent)] blur-2xl" />
        <div className="absolute inset-x-0 top-0 h-[560px] overflow-hidden">
          <div className="absolute left-1/2 top-[-120px] h-[900px] w-[220px] origin-top animate-beam bg-gradient-to-b from-white/25 via-white/5 to-transparent blur-3xl" />
          <div className="absolute left-[30%] top-[-120px] h-[800px] w-[120px] origin-top animate-beam bg-gradient-to-b from-white/10 to-transparent blur-3xl [animation-delay:-4s]" />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <motion.a href="#features" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}
            className="group mx-auto inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3.5 text-[12.5px] text-fg-dim backdrop-blur transition hover:border-white/20 hover:text-fg">
            <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-black">New</span>
            Forecasting agents now generally available
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </motion.a>

          <h1 className="mt-8 text-balance text-[clamp(2.6rem,7.4vw,5.9rem)] font-medium leading-[0.98] tracking-tightest text-gradient">
            <SplitText text="The decision layer for" delay={0.15} />
            <br className="hidden sm:block" />
            <span className="font-serif font-normal italic tracking-tight"><SplitText text="modern business." delay={0.55} /></span>
          </h1>

          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-7 max-w-2xl text-pretty text-[17px] leading-relaxed text-fg-dim sm:text-lg">
            NEXORA unifies your revenue, customer and operational data into one living model — then tells you what changed, why it matters, and what to do next.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 1.05, ease: [0.22, 1, 0.36, 1] }} className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/register" size="lg" className="w-full sm:w-auto">Start free trial <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" /></ButtonLink>
            <Button variant="secondary" size="lg" className="w-full sm:w-auto" onClick={demo}><Play className="h-3.5 w-3.5 fill-current" />Book a demo</Button>
          </motion.div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 1 }} className="mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-fg-mute">
            14-day trial · No credit card · Cancel anytime
          </motion.p>
        </div>

        <div ref={stage} id="product" className="relative mt-16 scroll-mt-24 [perspective:1800px] sm:mt-24">
          <motion.div style={{ rotateX: rotate, scale, y, transformOrigin: "50% 0%" }} className="relative will-change-transform">
            <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[40px] bg-[radial-gradient(60%_50%_at_50%_0%,rgba(255,255,255,0.12),transparent)] blur-3xl" aria-hidden />
            <ProductPreview />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
