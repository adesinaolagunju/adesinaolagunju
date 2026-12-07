export function ValidationMessage({ message }: { message?: string }) {
  if (!message) return null;
  return <p role="alert" className="text-sm text-red-700">{message}</p>;
}
