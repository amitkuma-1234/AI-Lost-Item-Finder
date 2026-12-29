/* eslint-disable @next/next/no-img-element -- small SVG files need no optimisation */
export function Logo({ className = "h-9" }: { className?: string }) {
  return <span className="inline-flex items-center gap-2">
    <img src="/brand/icon.svg" alt="" className={`${className} w-auto light:hidden`} /><img src="/brand/icon-light.svg" alt="" className={`${className} hidden w-auto light:block`} />
    <img src="/brand/wordmark.svg" alt="Blifark AI" className={`${className} w-auto scale-90 light:hidden`} /><img src="/brand/wordmark-light.svg" alt="Blifark AI" className={`${className} hidden w-auto scale-90 light:block`} />
  </span>;
}
export const Loading = ({ label = "Loading" }: { label?: string }) => <div role="status" className="grid place-items-center gap-2 py-16 text-soft"><img src="/brand/loading.svg" alt="" width={96} height={96} />{label}</div>;
