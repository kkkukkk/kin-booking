import type { QueryClient } from '@tanstack/react-query';

/** 환불 계좌·환불 요청 매핑·입출금 이력 쿼리 키 (캐시를 남기지 않는 사용자별 데이터) */
export const refundAccountQueryKey = ['refund_account'] as const;
export const refundRequestMappingQueryKey = ['refundRequestMapping'] as const;
export const paymentTransactionsQueryKey = ['paymentTransactions'] as const;

/** 로그아웃·사용자 전환·익명화 성공 시 환불 관련 캐시를 지운다 */
export const removeRefundQueries = (queryClient: QueryClient) => {
	queryClient.removeQueries({ queryKey: refundAccountQueryKey });
	queryClient.removeQueries({ queryKey: refundRequestMappingQueryKey });
	queryClient.removeQueries({ queryKey: paymentTransactionsQueryKey });
};
