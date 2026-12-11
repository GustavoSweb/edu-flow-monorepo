export type NotificationKind =
  | "PURCHASE_CONFIRMED" | "ENROLLMENT_GRANTED" | "INSTRUCTOR_APPROVED" | "INSTRUCTOR_REJECTED"
  | "COURSE_APPROVED" | "COURSE_CHANGES_REQUESTED" | "REFUND_REQUESTED" | "REFUND_CONFIRMED"
  | "REFUND_REJECTED" | "REFUND_FAILED" | "CERTIFICATE_ISSUED";

export type NotificationDto = {
  id: string; kind: NotificationKind; title: string; message: string; href: string; createdAt: string; readAt: string | null;
};
export type NotificationInboxDto = { items: NotificationDto[]; unread: number; nextCursor: string | null };
