import Link from "next/link";
export default function NotFound() { return <main className="mx-auto grid min-h-full max-w-md content-center gap-4 p-6 text-center"><h1>We could not find that page</h1><p className="text-soft">It may have been deleted, or you may not have access to it.</p><Link className="btn btn-main" href="/home">Go home</Link></main>; }
