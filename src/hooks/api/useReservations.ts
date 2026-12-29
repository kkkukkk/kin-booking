import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import useToast from "@/hooks/useToast";
import { Reservation } from "@/types/model/reservation";
import { CreateReservationDto, FetchReservationDto } from "@/types/dto/reservation";
import { createReservation, fetchReservation, fetchReservationWithEvent, cancelPendingReservation, approveReservation, confirmReservationWithPayment } from "@/api/reservation";
import { ConfirmReservationPaymentInput, ConfirmReservationResult } from "@/util/confirmReservation";
import { PaginationParams } from "@/util/pagination/type";
import { fetchMyReservationCancellations } from '@/api/myReservationCancellations';

export const useCreateReservation = () => {
	const queryClient = useQueryClient();

	return useMutation<Reservation, Error, CreateReservationDto>({
		mutationFn: createReservation,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['reservations'] });
		},
		onError: (error: Error) => {
			console.error('reservations 생성 실패:', error.message);
		},
	});
}

// 예매 승인
export const useApproveReservation = () => {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: approveReservation,
		onSuccess: () => {
			// 예매 관련 쿼리들 무효화
			queryClient.invalidateQueries({ queryKey: ['reservations'] });
			queryClient.invalidateQueries({ queryKey: ['tickets'] });
		},
	});
};

// 예매 확정 + 입금 저장 (원자적 RPC 한 번)
export const useConfirmReservationWithPayment = () => {
	const queryClient = useQueryClient();

	return useMutation<ConfirmReservationResult, Error, ConfirmReservationPaymentInput>({
		mutationFn: confirmReservationWithPayment,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['reservations'] });
			queryClient.invalidateQueries({ queryKey: ['tickets'] });
			queryClient.invalidateQueries({ queryKey: ['ticketGroups'] });
			queryClient.invalidateQueries({ queryKey: ['ticketStats'] });
			queryClient.invalidateQueries({ queryKey: ['paymentTransactions'] });
			queryClient.invalidateQueries({ queryKey: ['events'] });
			queryClient.invalidateQueries({ queryKey: ['events_with_current_status'] });
			queryClient.invalidateQueries({ queryKey: ['event_by_id'] });
		},
	});
};

// 예매 거절
export const useRejectReservation = () => {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: cancelPendingReservation,
		onSuccess: () => {
			// 예매 관련 쿼리들 무효화
			queryClient.invalidateQueries({ queryKey: ['reservations'] });
			queryClient.invalidateQueries({ queryKey: ['tickets'] });
		},
	});
};

// 사용자별 예매 내역 조회 (이벤트 정보 포함)
export const useReservationsByUserId = (userId: string) => {
	return useQuery({
		queryKey: ['reservations', 'user', userId],
		queryFn: () => fetchReservationWithEvent({ userId }),
		enabled: !!userId,
		retry: 1,
	});
};

// 마이페이지 예매 내역의 취소 티켓 조회
export const useMyReservationCancellations = (userId: string, reservationIds: string[]) => {
	return useQuery({
		queryKey: ['tickets', 'myReservationCancellations', userId, reservationIds],
		queryFn: () => fetchMyReservationCancellations(reservationIds),
		enabled: !!userId && reservationIds.length > 0,
		retry: 1,
		staleTime: 0,
	});
};

// 대기중 예매 취소
export const useCancelPendingReservation = () => {
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	return useMutation({
		mutationFn: cancelPendingReservation,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['reservations'] });
			showToast({ message: '예매 신청을 취소했어요', iconType: 'success', autoCloseTime: 3000 });
		},
		onError: () => {
			showToast({ message: '취소하지 못했어요. 잠시 후 다시 시도해 주세요', iconType: 'error', autoCloseTime: 3000 });
		},
	});
};

// 관리자용 전체 예매 조회 (이벤트 정보와 사용자 정보 포함)
export const useReservations = (params?: PaginationParams & FetchReservationDto) => {
	return useQuery({
		queryKey: ['reservations', 'admin', params],
		queryFn: () => fetchReservationWithEvent(params),
		retry: 1,
		staleTime: 0,
	});
};