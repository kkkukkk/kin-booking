import { formatKst, toEpochMs } from '@/util/kstDateTime';

export interface ReservationCancellationSummary {
	text: string;
}

export const getReservationCancellationSummary = (
	quantity: number,
	cancelledTickets: { cancelledAt: string | null }[],
): ReservationCancellationSummary | null => {
	if (cancelledTickets.length === 0) return null;

	let latest: string | null = null;
	let latestMs = -Infinity;
	for (const ticket of cancelledTickets) {
		if (!ticket.cancelledAt) continue;
		const ms = toEpochMs(ticket.cancelledAt);
		if (!Number.isNaN(ms) && ms > latestMs) {
			latest = ticket.cancelledAt;
			latestMs = ms;
		}
	}

	const count = `${quantity}장 중 ${cancelledTickets.length}장 취소`;
	return {
		text: latest
			? `${count} · ${formatKst(latest, 'MM/DD HH:mm').slice(0, 5)} 취소`
			: `${count} · 취소일 정보 없음`,
	};
};
