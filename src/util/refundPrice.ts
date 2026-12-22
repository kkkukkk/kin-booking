import { DEFAULT_REFUND_POLICY } from '../types/refund';
import { formatKst, kstCalendarDayDiff, toEpochMs } from './kstDateTime';

/** 환불 단가의 출처: 실제 입금(payment), 공연 티켓 가격 대체(event), 계산 불가(none) */
export type UnitPriceSource = 'payment' | 'event' | 'none';

export interface ResolvedUnitPrice {
	unitPrice: number;
	source: UnitPriceSource;
}

/**
 * 환불 계산용 단가.
 * - 양도받은 티켓: 원 결제 단가(입금액 ÷ 예매 수량). 입금액·수량이 없거나 0이면 공연 티켓 가격으로 대체
 * - 일반 티켓: 입금액 ÷ 예매 수량(수량 없으면 1). 입금 정보가 없으면 계산 불가(0)
 */
export const resolveRefundUnitPrice = (params: {
	isTransferred: boolean;
	/** 입금 정보가 없으면 null */
	paidAmount: number | null;
	reservedQuantity: number;
	eventTicketPrice: number;
}): ResolvedUnitPrice => {
	const { isTransferred, paidAmount, reservedQuantity, eventTicketPrice } = params;

	if (isTransferred) {
		if (paidAmount !== null && paidAmount > 0 && reservedQuantity > 0) {
			return { unitPrice: paidAmount / reservedQuantity, source: 'payment' };
		}
		return { unitPrice: eventTicketPrice, source: 'event' };
	}

	if (paidAmount === null) return { unitPrice: 0, source: 'none' };
	return { unitPrice: paidAmount / (reservedQuantity || 1), source: 'payment' };
};

/**
 * 환불 정책 금액. 신청 시각이 없거나(null) 공연일 이후·취소 불가 기간이면 0.
 * 금액 = 단가 × 보유 장수 × 환불 비율(%), 원 단위 내림.
 */
export const calculatePolicyRefundAmount = (params: {
	daysUntilEvent: number | null;
	unitPrice: number;
	ticketCount: number;
}): number => {
	const { daysUntilEvent, unitPrice, ticketCount } = params;
	if (daysUntilEvent === null) return 0;
	if (daysUntilEvent < 0) return 0;
	if (daysUntilEvent < DEFAULT_REFUND_POLICY.cancelableUntil) return 0;

	const refundRate = DEFAULT_REFUND_POLICY.refundRates.find((rate) => daysUntilEvent >= rate.daysBefore);
	if (!refundRate) return 0;

	return Math.floor(unitPrice * ticketCount * (refundRate.rate / 100));
};

/** 같은 신청 조건(신청일 KST·비율)을 가진 티켓 묶음 한 줄 */
export interface RefundRateGroup {
	/** 신청 시각이 없으면 null */
	cancelRequestedAt: string | null;
	daysUntilEvent: number | null;
	/** 적용 비율(%). 환불 불가·확인 불가면 0 */
	rate: number;
	ticketCount: number;
	/** 이 줄의 금액 (같은 비율의 줄이 여럿이면 비율별 금액을 장수 비율로 나눈 값) */
	amount: number;
}

export interface TicketRefundBreakdown {
	total: number;
	/** 신청 조건별로 묶은 줄 (신청 시각 오름차순, 시각 없는 티켓은 마지막) */
	groups: RefundRateGroup[];
	/** 신청 조건(비율·일수·시각 유무)이 티켓마다 다른지. 표시를 줄별로 나눌지 정한다 */
	hasDifferentRates: boolean;
	/** 신청 시각이 없는 티켓이 하나라도 있는지 */
	hasUnknown: boolean;
}

/** 신청 시각 기준 환불 비율(%)과 일수. 신청 시각이 없으면 null */
export const getRefundRateForRequest = (
	cancelRequestedAt: string | null,
	eventDate: string
): { daysUntilEvent: number | null; rate: number } => {
	if (!cancelRequestedAt) return { daysUntilEvent: null, rate: 0 };
	const daysUntilEvent = kstCalendarDayDiff(cancelRequestedAt, eventDate);
	return { daysUntilEvent, rate: refundRateForDays(daysUntilEvent) };
};

const refundRateForDays = (daysUntilEvent: number | null): number => {
	if (daysUntilEvent === null) return 0;
	if (daysUntilEvent < 0) return 0;
	if (daysUntilEvent < DEFAULT_REFUND_POLICY.cancelableUntil) return 0;
	return DEFAULT_REFUND_POLICY.refundRates.find((rate) => daysUntilEvent >= rate.daysBefore)?.rate ?? 0;
};

/**
 * 티켓별 환불 금액의 합.
 * - 각 티켓은 자기 cancel_requested_at의 KST 날짜로 비율을 정한다 (묶음의 가장 이른 시각을 쓰지 않는다).
 * - 비율이 같은 티켓끼리는 기존처럼 한 번에 계산(단가 × 장수 × 비율, 원 단위 내림)해 기존 금액과 같아진다.
 * - 비율이 다르면 비율별 금액을 더한다.
 * - 신청 시각이 없는 티켓은 비율을 정하지 않고 0원.
 */
export const calculateTicketRefundBreakdown = (params: {
	cancelRequestedAts: (string | null)[];
	eventDate: string;
	unitPrice: number;
	/** 묶음 장수. 티켓별 시각 목록이 이보다 적으면 나머지는 신청 시각 없음으로 본다 */
	ticketCount: number;
}): TicketRefundBreakdown => {
	const { cancelRequestedAts, eventDate, unitPrice, ticketCount } = params;
	const times: (string | null)[] = cancelRequestedAts.slice(0, ticketCount);
	while (times.length < ticketCount) times.push(null);

	const buckets = new Map<string, RefundRateGroup>();
	times.forEach((time) => {
		const { daysUntilEvent, rate } = getRefundRateForRequest(time, eventDate);
		// 같은 비율이라도 신청 시각이 없는 티켓과 있는 티켓은 구분해서 보여준다
		const key = time ? `d:${daysUntilEvent}:r:${rate}` : 'unknown';
		const bucket = buckets.get(key);
		if (bucket) {
			bucket.ticketCount++;
			if (time && bucket.cancelRequestedAt && toEpochMs(time) < toEpochMs(bucket.cancelRequestedAt)) {
				bucket.cancelRequestedAt = time;
			}
		} else {
			buckets.set(key, { cancelRequestedAt: time, daysUntilEvent, rate, ticketCount: 1, amount: 0 });
		}
	});

	const groups = Array.from(buckets.values()).map((group) => ({ ...group, amount: 0 }));

	// 금액은 비율별로 한 번에 계산한다(신청일이 달라도 비율이 같으면 기존처럼 원 단위 내림 한 번).
	// 비율별 금액을 그 비율의 표시 줄들에 장수 비율로 나눠 담아 줄 합계 = 전체 합계가 되게 한다.
	const byRate = new Map<string, RefundRateGroup[]>();
	groups.forEach((group) => {
		const key = group.cancelRequestedAt === null ? 'unknown' : `r:${group.rate}`;
		byRate.set(key, [...(byRate.get(key) ?? []), group]);
	});
	byRate.forEach((lines) => {
		if (lines[0].cancelRequestedAt === null) return; // 신청 시각 없음 → 0원
		const count = lines.reduce((sum, line) => sum + line.ticketCount, 0);
		const amount = Math.floor(unitPrice * count * (lines[0].rate / 100));
		let allocated = 0;
		lines.forEach((line, index) => {
			line.amount = index === lines.length - 1 ? amount - allocated : Math.floor((amount * line.ticketCount) / count);
			allocated += line.amount;
		});
	});
	groups.sort((a, b) => {
		if (!a.cancelRequestedAt) return b.cancelRequestedAt ? 1 : 0;
		if (!b.cancelRequestedAt) return -1;
		return toEpochMs(a.cancelRequestedAt) - toEpochMs(b.cancelRequestedAt);
	});

	return {
		total: groups.reduce((sum, group) => sum + group.amount, 0),
		groups,
		hasDifferentRates: groups.length > 1,
		hasUnknown: groups.some((group) => group.cancelRequestedAt === null),
	};
};

/** 신청 시점 표시 문구 */
export const describeRefundTiming = (daysUntilEvent: number | null): string => {
	if (daysUntilEvent === null) return '신청 시각 없음';
	if (daysUntilEvent < 0) return '공연일 이후 취소 신청';
	if (daysUntilEvent === 0) return '공연일 당일 취소 신청';
	return `공연일 ${daysUntilEvent}일 전 취소 신청`;
};

/** 비율 표시 문구 */
export const describeRefundRate = (group: Pick<RefundRateGroup, 'cancelRequestedAt' | 'rate'>): string => {
	if (group.cancelRequestedAt === null) return '확인 불가 (신청 시각 없음)';
	return group.rate > 0 ? `${group.rate}%` : '환불 불가';
};

/** 신청 시각 표시 (KST) */
export const formatRequestTime = (cancelRequestedAt: string | null): string =>
	cancelRequestedAt ? formatKst(cancelRequestedAt, 'YYYY-MM-DD HH:mm') : '신청 시각 없음';
