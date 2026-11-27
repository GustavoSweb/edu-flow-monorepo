import { Container, IconLock, Logo } from "@/shared/ui";

export function CheckoutHeader() {
  return (
    <header className="border-b border-border bg-bg">
      <Container className="flex h-16 items-center justify-between">
        <Logo />
        <p className="flex items-center gap-2 text-sm text-muted">
          <IconLock size={16} className="text-success" /> Pagamento protegido
        </p>
      </Container>
    </header>
  );
}
