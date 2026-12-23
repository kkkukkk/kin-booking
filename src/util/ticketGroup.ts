import type { TicketGroupApiResponse, TicketGroupDto } from '../types/dto/ticket';
import { toEpochMs } from './kstDateTime';

type TicketGroupKeySource = Pick<TicketGroupApiResponse, 'eventId' | 'reservationId' | 'ownerId' | 'transferredAt' | 'status'>;

/** 사용자(마이페이지) 스택 키의 재료: 현재 사용자 기준이라 소유자는 필요 없다 */
type UserTicketStackKeySource = Pick<TicketGroupApiResponse, 'eventId' | 'reservationId' | 'transferredAt' | 'status'>;

/**
 * 관리자 티켓 묶음 키: 공연 + 예매 + 현재 소유자 + 양도받은 티켓 여부 + 티켓 상태.
 * 상태까지 키에 넣어 사용가능/취소신청/사용완료 등이 섞인 묶음이 첫 티켓 상태로 뭉개지지 않게 한다.
 * (양도 여부 기준은 사용자 화면 스택과 같다)
 */
export const getTicketGroupKey = (ticket: TicketGroupKeySource): string =>
	`${ticket.eventId}_${ticket.reservationId}_${ticket.ownerId}_${ticket.transferredAt ? 'transferred' : 'normal'}_${ticket.status}`;

/**
 * 사용자 마이페이지 스택 키: 공연 + 예매 + 양도받은 티켓 여부 + 티켓 상태.
 * 관리자 묶음 키와 같은 기준(상태 포함)으로 나눠, 상태가 섞인 스택이 첫 티켓 상태로 표시되지 않게 한다.
 */
export const getUserTicketStackKey = (ticket: UserTicketStackKeySource): string =>
	`${ticket.eventId}-${ticket.reservationId}-${ticket.transferredAt ? 'transferred' : 'normal'}-${ticket.status}`;

/** 묶음 안에서 가장 이른 취소 신청 시각 */
export const earlierCancelRequestedAt = (current: string | null, next: string | null | undefined): string | null => {
	if (!next) return current;
	if (!current) return next;
	return toEpochMs(next) < toEpochMs(current) ? next : current;
};

/** 티켓 행들을 관리자 묶음(상태별로 분리)으로 묶는다. 묶음 순서는 처음 등장한 순서. */
export const buildTicketGroups = (tickets: TicketGroupApiResponse[]): TicketGroupDto[] => {
	const grouped = new Map<string, TicketGroupDto>();

	tickets.forEach((ticket) => {
		const groupKey = getTicketGroupKey(ticket);
		let group = grouped.get(groupKey);

		if (!group) {
			group = {
				eventId: ticket.eventId,
				reservationId: ticket.reservationId,
				ownerId: ticket.ownerId,
				eventName: ticket.event.eventName,
				eventDate: ticket.event.eventDate,
				userName: ticket.user.name,
				status: ticket.status,
				ticketCount: 0,
				createdAt: ticket.createdAt,
				updatedAt: ticket.updatedAt,
				isTransferred: !!ticket.transferredAt,
				cancelRequestedAt: null,
				cancelRequestedAts: [],
			};
			grouped.set(groupKey, group);
		}

		group.ticketCount++;
		group.cancelRequestedAt = earlierCancelRequestedAt(group.cancelRequestedAt, ticket.cancelRequestedAt);
		group.cancelRequestedAts.push(ticket.cancelRequestedAt ?? null);
	});

	return Array.from(grouped.values());
};

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * 관리자 목록 정렬: 취소신청 묶음 먼저 → 생성일 최신순 → 키 순(조회 순서와 무관하게 항상 같은 순서).
 */
export const compareTicketGroups = (a: TicketGroupDto, b: TicketGroupDto): number => {
	const aRequested = a.status === 'cancel_requested';
	const bRequested = b.status === 'cancel_requested';
	if (aRequested !== bRequested) return aRequested ? -1 : 1;

	const byCreatedAt = toEpochMs(b.createdAt) - toEpochMs(a.createdAt);
	if (byCreatedAt !== 0 && !Number.isNaN(byCreatedAt)) return byCreatedAt;

	return (
		compareText(a.eventId, b.eventId) ||
		compareText(a.reservationId, b.reservationId) ||
		compareText(a.ownerId, b.ownerId) ||
		compareText(a.isTransferred ? 'transferred' : 'normal', b.isTransferred ? 'transferred' : 'normal') ||
		compareText(a.status, b.status)
	);
};
