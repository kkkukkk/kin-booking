import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRefundRequestMapping,
  getRefundRequestMappingByReservation,
  getRefundRequestMappingsByUserId
} from '@/api/refundRequestMapping';
import { refundRequestMappingQueryKey } from '@/hooks/api/refundQueryKeys';

// 환불 요청 매핑 생성
export const useCreateRefundRequestMapping = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createRefundRequestMapping,
    onSuccess: () => {
      // 관련 쿼리 무효화
      queryClient.invalidateQueries({ queryKey: refundRequestMappingQueryKey });
    },
  });
};

// 예매 ID로 환불 요청 매핑 조회
export const useRefundRequestMappingByReservation = (
  reservationId: string,
  userId: string,
  eventId: string,
  isTransferred: boolean,
  /** false면 조회하지 않는다 (예: 환불계좌 모달을 열었을 때만 조회) */
  enabled: boolean = true
) => {
  return useQuery({
    queryKey: [...refundRequestMappingQueryKey, 'reservation', reservationId, userId, eventId, isTransferred],
    queryFn: () => getRefundRequestMappingByReservation(reservationId, userId, eventId, isTransferred),
    enabled: enabled && !!reservationId && !!userId && !!eventId,
    retry: 1,
    retryDelay: 1000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  });
};

// 사용자 ID로 환불 요청 매핑 목록 조회
export const useRefundRequestMappingsByUserId = (userId: string) => {
  return useQuery({
    queryKey: [...refundRequestMappingQueryKey, 'user', userId],
    queryFn: () => getRefundRequestMappingsByUserId(userId),
    enabled: !!userId,
    retry: 1,
    retryDelay: 1000,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  });
};
