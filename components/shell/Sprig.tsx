/** A leafy sprig in the current colour (decorative): around the tablet frame, in the side menu, on the sign-in pages. */
export function Sprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <path d="M200 392 C200 300 190 200 160 90" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M186 250 C140 236 110 196 110 150 C156 160 182 200 186 250 Z" fill="currentColor" />
      <path d="M176 180 C216 160 236 120 230 80 C190 96 170 136 176 180 Z" fill="currentColor" opacity="0.8" />
      <path d="M194 320 C240 310 268 274 272 234 C226 238 200 274 194 320 Z" fill="currentColor" />
    </svg>
  );
}
