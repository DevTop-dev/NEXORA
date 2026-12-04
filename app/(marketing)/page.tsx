import { Hero } from "@/components/marketing/hero";
import { AskDemo, FAQSection, Features, FinalCTA, HowItWorks, LogoCloud, Pricing, Stats, Testimonials } from "@/components/marketing/sections";

export default function Landing() {
  return (
    <>
      <Hero />
      <LogoCloud />
      <Stats />
      <Features />
      <HowItWorks />
      <AskDemo />
      <Pricing />
      <Testimonials />
      <FAQSection />
      <FinalCTA />
    </>
  );
}
