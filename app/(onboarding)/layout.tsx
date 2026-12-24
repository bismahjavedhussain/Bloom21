import { OuterLeaves } from "@/components/shell/AppShell";
import { BrandSide } from "@/components/shell/BrandSide";

/**
 * First-run screens (language, then account): no tab bar. Phones and tablets: the same frame as the app. A PC: what
 * Bloom 21 is on one half of the window, the form in the middle of the other (globals.css ".onboarding").
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OuterLeaves />
      <div className="app-frame onboarding" data-mood="sage">
        <BrandSide />
        <main className="flex min-h-dvh flex-col px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] lg:mx-auto lg:w-full lg:max-w-[32rem] lg:justify-center lg:px-8 lg:py-10 lg:*:flex-none">
          {children}
        </main>
      </div>
    </>
  );
}
