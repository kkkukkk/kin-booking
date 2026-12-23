import { EventStatus } from '../types/model/events';

/** event_with_reservation_view에서 좌석 현황에 필요한 값 */
export interface EventSeatInfo {
	eventId: string;
	seatCapacity: number;
	reservedQuantity: number;
	remainingQuantity: number;
}

/**
 * 남은 좌석. event_with_reservation_view의 remaining_quantity와 같은 기준:
 * 정원 - (active, cancel_requested, used 티켓 수 = reserved_quantity).
 */
export const getRemainingSeats = (seat: Pick<EventSeatInfo, 'seatCapacity' | 'reservedQuantity' | 'remainingQuantity'>): number => {
	if (Number.isFinite(seat.remainingQuantity)) return seat.remainingQuantity;
	return seat.seatCapacity - seat.reservedQuantity;
};

/** 매진 상태인데 남은 좌석이 생긴 경우 (완료 공연 제외) */
export const hasReopenedSeats = (status: EventStatus | string | null | undefined, remaining: number | null | undefined): boolean =>
	status === EventStatus.SoldOut && typeof remaining === 'number' && remaining >= 1;

/** "여유분 오픈" 버튼 표시 조건 */
export const canOpenSpareSeats = (
	status: EventStatus | string | null | undefined,
	remaining: number | null | undefined,
	canManageEvents: boolean,
): boolean => canManageEvents && hasReopenedSeats(status, remaining);
