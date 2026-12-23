export interface RefundRequestMapping {
  id: string;
  userId: string;
  refundAccountId: string;
  reservationId: string;
  eventId: string;
  /** 묶음 구분: false=일반 묶음(transferred_at 없음), true=양도받은 묶음 */
  isTransferred: boolean;
  createdAt: string;
}

export interface CreateRefundRequestMappingRequest {
  userId: string;
  refundAccountId: string;
  reservationId: string;
  eventId: string;
  /** 취소 신청하는 묶음이 양도받은 묶음인지 (스택 첫 티켓의 transferredAt 유무) */
  isTransferred: boolean;
}
