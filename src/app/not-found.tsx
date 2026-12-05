import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm text-[#68EF3F]">404</p>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link href="/" className="text-sm text-white/65 hover:text-white underline underline-offset-4">
        Back to FolioQR
      </Link>
    </main>
  );
}
