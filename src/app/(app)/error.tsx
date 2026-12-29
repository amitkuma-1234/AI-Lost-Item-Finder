"use client";
export default function E({ retry }: { error: unknown; retry: () => void }) {
  return <div role="alert" className="card mt-16 text-center"><h1>Something went wrong</h1><p className="my-3 text-soft">Your photos are safe. Check your connection and try again.</p><button className="btn btn-main" onClick={retry}>Try again</button></div>;
}
