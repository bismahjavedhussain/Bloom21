import { OuterLeaves } from "@/components/shell/AppShell";

/** First-run screens (language, then account): no tab bar, the same phone-width frame as the app, centred. */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OuterLeaves />
      <div className="app-frame" data-mood="sage">
        <main className="flex min-h-dvh flex-col px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
          {children}
        </main>
      </div>
    </>
  );
}
