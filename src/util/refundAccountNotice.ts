/**
 * 취소 신청 환불계좌 입력 화면의 안내 문구 표시 조건 (순수 함수).
 *
 * 같은 예매·같은 묶음(일반/양도받은)을 다시 취소 신청하면 매핑이 upsert로 최신 계좌로 덮어써진다(현재 동작 유지).
 * 이미 저장된 매핑이 있을 때만 그 사실을 알린다.
 */

export const SHARED_REFUND_ACCOUNT_NOTICE =
	'입력한 계좌는 이 예매의 다른 취소 신청 건에도 함께 적용돼요.';

/**
 * 안내를 보여줄지 결정한다.
 * - 조회가 끝나기 전(undefined)이나 조회 실패, 매핑 없음(null)이면 보여주지 않는다.
 * - 같은 예매·같은 묶음에 매핑이 이미 있으면 보여준다.
 */
export const shouldShowSharedRefundAccountNotice = (
	mapping: { refundAccountId: string } | null | undefined,
	isFetched: boolean
): boolean => isFetched && !!mapping && !!mapping.refundAccountId;
