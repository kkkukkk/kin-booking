import { TicketStatus } from "../model/ticket";
import { Events } from "../model/events";

export interface TicketGroupDto {
  eventId: string;
  reservationId: string;
  ownerId: string;
  eventName: string;
  eventDate: string;
  userName: string;
  status: string;
  ticketCount: number;
  createdAt: string;
  updatedAt: string;
  /** 양도받은 티켓 묶음 여부 (ticket.transferred_at 유무). 사용자 화면 스택과 같은 기준 */
  isTransferred: boolean;
  /** 묶음 안에서 가장 이른 ticket.cancel_requested_at (없으면 null). 표시용 대표값 */
  cancelRequestedAt: string | null;
  /** 묶음 안 티켓별 ticket.cancel_requested_at (신청 시각 없는 티켓은 null). 환불 비율은 티켓별로 계산한다 */
  cancelRequestedAts: (string | null)[];
}

export interface FetchTicketGroupDto {
  keyword?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
}

export interface TicketGroupApiResponse {
  eventId: string;
  reservationId: string;
  ownerId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  transferredAt: string | null;
  cancelRequestedAt: string | null;
  event: {
    eventName: string;
    eventDate: string;
  };
  user: {
    name: string;
  };
}

export interface TicketWithEventDto {
  id: string;
  reservationId: string;
  eventId: string;
  ownerId: string;
  status: TicketStatus;
  transferredAt: string | null;
  cancelRequestedAt: string | null;
  createdAt: string;
  updatedAt: string;
  color: string;
  isRare: boolean;
  rareVariant?: 'neon' | 'gradient' | null;
  ticketNumber: number;
  event: Events;
}

export interface TransferTicketsRequestDto {
  reservationId: string;
  eventId: string;
  toUserId: string;
  fromUserId: string;
  transferCount: number;
  reason?: string | null;
}

export interface TicketListViewDto {
  name: string;
  email: string;
  phone_number: string;
  ticket_holder: string | null;
  ticket_count: number;
  ticket_numbers: number[];
  event_id: string;
  ticket_statuses: string[];
}