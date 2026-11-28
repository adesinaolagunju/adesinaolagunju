"use client";

export default function ErrorBoundary({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main role="alert" className="p-8">
      <h1>Something went wrong.</h1>
      <p>Please try again.</p>
      <button type="button" onClick={retry} className="mt-4 underline">Try again</button>
    </main>
  );
}
