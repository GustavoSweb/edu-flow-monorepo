import { endSession } from "../api/end-session";

export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={endSession}>
      <button type="submit" className={className}>
        Sair
      </button>
    </form>
  );
}
