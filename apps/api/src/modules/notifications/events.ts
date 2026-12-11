import type { NotificationKind, Prisma } from "../../generated/prisma/client";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type Event = {
  eventKey: string; userId: string; kind: NotificationKind; title: string; message: string;
  href: string; mailSubject?: string; referenceId?: string;
};

export async function recordNotification(db: Prisma.TransactionClient, event: Event) {
  if (!await db.user.findUnique({ where: { id: event.userId, erasedAt: null }, select: { id: true } })) return;
  await db.notification.createMany({ data: { ...event, nextAttemptAt: event.mailSubject ? new Date() : null }, skipDuplicates: true });
}

export const orderNotificationKey = (id: string) => `order:${id}`;

export function orderConfirmed(db: Prisma.TransactionClient, order: {
  id: string; buyerId: string; courseTitle: string; course: { slug: string };
  totalCents: number; method: "PIX" | "CARD" | "FREE";
}) {
  const free = order.method === "FREE";
  const title = free ? "Matrícula confirmada" : "Compra confirmada";
  const message = free ? `Sua matrícula gratuita em ${order.courseTitle} foi liberada.`
    : `Recebemos ${money.format(order.totalCents / 100)} via ${order.method === "PIX" ? "Pix" : "cartão"} por ${order.courseTitle}. Seu acesso foi liberado. Pedido ${order.id}.`;
  return recordNotification(db, { eventKey: orderNotificationKey(order.id), userId: order.buyerId,
    kind: free ? "ENROLLMENT_GRANTED" : "PURCHASE_CONFIRMED", title, message,
    href: `/meus-cursos/${encodeURIComponent(order.course.slug)}`, mailSubject: `EduFlow | ${free ? title : "Recibo de compra"}` });
}

export const applicationEventKey = (id: string) => `instructor-application:${id}`;

export function applicationDecided(db: Prisma.TransactionClient, application: {
  id: string; applicantId: string; status: "REVIEW" | "APPROVED" | "REJECTED"; reason: string | null;
}, retryDate?: string) {
  const approved = application.status === "APPROVED";
  const title = approved ? "Solicitação de instrutor aprovada" : "Resposta à solicitação de instrutor";
  return recordNotification(db, { eventKey: applicationEventKey(application.id), userId: application.applicantId,
    kind: approved ? "INSTRUCTOR_APPROVED" : "INSTRUCTOR_REJECTED", title, mailSubject: title,
    message: approved ? "Seu perfil foi atualizado para instrutor. Você já pode cadastrar cursos." :
      ["Sua solicitação foi recusada.", application.reason, retryDate ? `Você pode se candidatar novamente a partir de ${retryDate}.` : null].filter(Boolean).join(" "),
    href: "/quero-ser-instrutor/status" });
}

export function courseReviewed(db: Prisma.TransactionClient, course: { id: string; ownerId: string; revision: number; title: string },
  approved: boolean, comment: string) {
  const title = approved ? "Curso aprovado" : "Ajustes solicitados no curso";
  return recordNotification(db, { eventKey: `course-review:${course.id}:${course.revision}`, userId: course.ownerId,
    kind: approved ? "COURSE_APPROVED" : "COURSE_CHANGES_REQUESTED", title, mailSubject: `EduFlow | ${title}`,
    message: approved ? `Seu curso ${course.title} está publicado no catálogo.` : `A revisão de ${course.title} pediu os seguintes ajustes: ${comment}`,
    href: `/instrutor/cursos/${course.id}/dados` });
}

export function refundChanged(db: Prisma.TransactionClient, refund: { id: string; attempt: number; automatic: boolean },
  order: { id: string; buyerId: string; courseTitle: string; totalCents: number },
  status: "REQUESTED" | "COMPLETED" | "REJECTED" | "FAILED", note?: string) {
  const messages = {
    REQUESTED: { title: "Pedido de reembolso recebido", message: refund.automatic ? "Seu pedido foi aprovado para estorno automático." : "Seu pedido está em análise." },
    COMPLETED: { title: "Reembolso confirmado", message: `Confirmamos o estorno de ${money.format(order.totalCents / 100)} de ${order.courseTitle} para o meio de pagamento original. Pedido ${order.id}.` },
    REJECTED: { title: "Reembolso recusado", message: note ?? "O pedido foi recusado após análise." },
    FAILED: { title: "Estorno não concluído", message: "A Stripe informou que o estorno falhou. Acompanhe o pedido para ver a próxima atualização." },
  };
  const kinds = { REQUESTED: "REFUND_REQUESTED", COMPLETED: "REFUND_CONFIRMED", REJECTED: "REFUND_REJECTED", FAILED: "REFUND_FAILED" } as const;
  const { title, message } = messages[status];
  return recordNotification(db, { eventKey: `refund:${refund.id}:${status}:${refund.attempt}`, kind: kinds[status],
    userId: order.buyerId, title, message, referenceId: refund.id, href: `/pedidos/${order.id}/reembolso/confirmado`,
    ...(status !== "REQUESTED" && { mailSubject: `EduFlow | ${title}` }) });
}

export function certificateIssued(db: Prisma.TransactionClient, certificate: { id: string; course: string }, userId: string) {
  return recordNotification(db, { eventKey: `certificate:${certificate.id}`, userId, kind: "CERTIFICATE_ISSUED",
    title: "Certificado emitido", message: `Seu certificado de conclusão de ${certificate.course} está disponível em Meus certificados.`,
    href: "/certificados", mailSubject: "EduFlow | Certificado emitido" });
}
