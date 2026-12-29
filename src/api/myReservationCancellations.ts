import { supabase } from '@/lib/supabaseClient';
import { TicketStatus } from '@/types/model/ticket';

export interface MyCancelledTicket {
	id: string;
	reservationId: string;
	cancelledAt: string | null;
}

interface CancelledTicketRow {
	id: string;
	reservation_id: string;
	cancelled_at: string | null;
}

const CHUNK_SIZE = 100;
const PAGE_SIZE = 1000;

/** 마이페이지 예매 내역 전용. 현재 사용자에게 허용된 ticket 행만 조회한다. */
export const fetchMyReservationCancellations = async (reservationIds: string[]): Promise<MyCancelledTicket[]> => {
	const result: MyCancelledTicket[] = [];
	for (let start = 0; start < reservationIds.length; start += CHUNK_SIZE) {
		const chunk = reservationIds.slice(start, start + CHUNK_SIZE);
		for (let offset = 0; ; offset += PAGE_SIZE) {
			const { data, error } = await supabase
				.from('ticket')
				.select('id, reservation_id, cancelled_at')
				.in('reservation_id', chunk)
				.eq('status', TicketStatus.Cancelled)
				.order('id', { ascending: true })
				.range(offset, offset + PAGE_SIZE - 1);
			if (error) throw error;
			const rows: CancelledTicketRow[] = data ?? [];
			for (const row of rows) {
				result.push({
					id: row.id,
					reservationId: row.reservation_id,
					cancelledAt: row.cancelled_at,
				});
			}
			if (rows.length < PAGE_SIZE) break;
		}
	}
	return result;
};
