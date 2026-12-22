/**
 * 예매 확정 + 입금 저장을 한 번에 처리하는 RPC(confirm_reservation_with_payment)용 순수 헬퍼.
 */

/** p_ticket_data 한 항목. 일반 티켓은 color를 보내지 않는다(DB가 공연 ticket_color → 기본 그라데이션 순으로 채움). */
export interface ConfirmTicketDataItem {
	color?: string;
	is_rare: boolean;
}

/** RPC 반환값 {reservation_id, payment_id, payment_reused} */
export interface ConfirmReservationResult {
	reservationId: string;
	paymentId: string;
	paymentReused: boolean;
}

export interface ConfirmReservationPaymentInput {
	reservationId: string;
	amount: number;
	accountHolder: string;
	note: string;
}

/**
 * 티켓 데이터 생성. 수량만큼 만들고, 각 티켓은 2% 확률로 희귀 티켓(무작위 그라데이션/네온 색)이 된다.
 * 일반 티켓의 색은 DB가 정하므로 여기서는 넣지 않는다.
 */
export const buildConfirmTicketData = (
	quantity: number,
	random: () => number = Math.random,
	rareColor: (useNeon: boolean) => string
): ConfirmTicketDataItem[] => {
	const items: ConfirmTicketDataItem[] = [];
	for (let i = 0; i < quantity; i++) {
		const isRare = random() < 0.02;
		if (isRare) {
			items.push({ color: rareColor(random() < 0.5), is_rare: true });
		} else {
			items.push({ is_rare: false });
		}
	}
	return items;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

/** RPC 반환값이 기대한 모양인지 확인하고 타입이 붙은 결과로 바꾼다. 아니면 null */
export const parseConfirmReservationResult = (value: unknown): ConfirmReservationResult | null => {
	if (!isRecord(value)) return null;
	const { reservation_id: reservationId, payment_id: paymentId, payment_reused: paymentReused } = value;
	if (typeof reservationId !== 'string' || typeof paymentId !== 'string' || typeof paymentReused !== 'boolean') {
		return null;
	}
	return { reservationId, paymentId, paymentReused };
};

const readError = (error: unknown): { code: string; message: string } => {
	if (!isRecord(error)) return { code: '', message: '' };
	return {
		code: typeof error.code === 'string' ? error.code : '',
		message: typeof error.message === 'string' ? error.message : '',
	};
};

const APPROVE_FAILURE_PREFIX = 'Failed to approve reservation safely:';

/**
 * RPC 오류 → 관리자에게 보여줄 한국어 문구 (코드 + 메시지 기준).
 * 실패하면 입금 저장과 확정이 함께 취소되므로 문구에도 그 점을 알린다.
 */
export const getConfirmReservationErrorMessage = (error: unknown): string => {
	const { code, message } = readError(error);
	const kept = ' 입금 정보는 저장되지 않았고 예매는 대기 상태로 유지됩니다.';

	if (code === '42501' || message.includes('FORBIDDEN')) {
		return message.includes('operator not found')
			? '로그인 정보를 확인할 수 없어 예매를 확정할 수 없어요. 다시 로그인해주세요.'
			: '권한이 없어요. 관리자만 예매를 확정할 수 있습니다.';
	}

	if (message.includes('Invalid payment amount')) return '입금액 오류: 입금 금액은 0원보다 커야 합니다.';
	if (message.includes('Invalid depositor name')) return '입금자명 오류: 입금자명을 입력해주세요.';
	if (message.includes('Reservation not found')) return '예매 없음: 해당 예매를 찾을 수 없습니다. 목록을 새로고침해주세요.';
	if (message.includes('Reservation is not in pending status')) return '이미 처리된 예매: 대기 중인 예매만 확정할 수 있습니다. 목록을 새로고침해주세요.';

	if (message.includes(APPROVE_FAILURE_PREFIX)) {
		const cause = message.slice(message.indexOf(APPROVE_FAILURE_PREFIX) + APPROVE_FAILURE_PREFIX.length).trim();
		return `확정 실패: ${cause || '원인을 확인할 수 없습니다.'}.${kept}`;
	}

	// 좌석 사전 확인 등 프론트에서 만든 한국어 오류는 그대로 보여준다
	if (!code && message && /[가-힣]/.test(message)) return `${message}${kept}`;

	return `예매 확정에 실패했습니다. 잠시 후 다시 시도해주세요.${kept}`;
};

export interface ConfirmPaymentFormInput {
	depositorName: string;
	amount: number;
}

/**
 * 입금 정보 입력값의 제출 전 검사. 문제가 있으면 보여줄 문구를, 없으면 null을 돌려준다.
 * 스피너를 띄우기 전에 호출한다.
 */
export const validateConfirmPaymentInput = ({ depositorName, amount }: ConfirmPaymentFormInput): string | null => {
	if (!depositorName.trim()) return '입금자명을 입력해주세요.';
	if (!Number.isFinite(amount) || amount <= 0) return '입금 금액을 입력해주세요.';
	return null;
};

/** 로그인 사용자(appUserId)를 확인할 수 없을 때 문구 */
export const LOGIN_INFO_MISSING_MESSAGE = '로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.';
