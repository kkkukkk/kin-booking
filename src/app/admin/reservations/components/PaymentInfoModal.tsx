'use client';

import { useState } from 'react';
import { useConfirmReservationWithPayment } from '@/hooks/api/useReservations';
import { useEventById } from '@/hooks/api/useEvents';
import { Reservation } from '@/types/model/reservation';
import Modal from '@/components/Modal';
import Button from '@/components/base/Button';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import useToast from '@/hooks/useToast';
import { useSpinner } from '@/hooks/useSpinner';
import { useAppUserId } from '@/hooks/api/useCanonicalUser';

// 분리된 컴포넌트들
import ReservationInfo from './ReservationInfo';
import PaymentForm from './PaymentForm';
import ReservationSeatInfo from '@/app/events/[eventId]/components/ReservationSeatInfo';
import {
  getConfirmReservationErrorMessage,
  validateConfirmPaymentInput,
  LOGIN_INFO_MISSING_MESSAGE,
  ConfirmReservationResult,
} from '@/util/confirmReservation';

interface PaymentInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservation: Reservation;
  /** 확정 성공 시 호출. 모달은 성공했을 때만 닫힌다 */
  onSuccess: (result: ConfirmReservationResult) => void;
  getUserName: (userId: string) => string;
  getEventName: (eventId: string) => string;
  ticketPrice: number;
}

const PaymentInfoModal = ({
  isOpen,
  onClose,
  reservation,
  onSuccess,
  getUserName,
  getEventName,
  ticketPrice,
}: PaymentInfoModalProps) => {
  const theme = useAppSelector((state: RootState) => state.theme.current);
  const { showToast } = useToast();
  const { showSpinner, hideSpinner } = useSpinner();
  const { appUserId } = useAppUserId();

  // 이벤트 정보 조회 (좌석 정보 포함)
  const { data: eventData } = useEventById(reservation.eventId);

  // 입금 받은 정보 상태
  const [paymentInfo, setPaymentInfo] = useState({
    depositorName: '',
    amount: 0, // 기본값: 0원
    note: '',
  });

  // 입금 저장 + 예매 확정을 한 번의 RPC로 처리
  const confirmMutation = useConfirmReservationWithPayment();

  // 입력 핸들러
  const handleInputChange = (field: string, value: string | number) => {
    setPaymentInfo(prev => ({ ...prev, [field]: value }));
  };

  // 입금 정보 저장 + 예매 확정
  const handleSubmit = async () => {
    // 유효성 검사 (스피너를 띄우기 전에 끝낸다)
    const validationMessage = validateConfirmPaymentInput(paymentInfo);
    if (validationMessage) {
      showToast({ message: validationMessage, iconType: 'error', autoCloseTime: 3000 });
      return;
    }
    if (!appUserId) {
      // 모달은 열어 두고 입력값도 그대로 둔다
      showToast({ message: LOGIN_INFO_MISSING_MESSAGE, iconType: 'error', autoCloseTime: 3000 });
      return;
    }

    showSpinner();
    try {
      const result = await confirmMutation.mutateAsync({
        reservationId: reservation.id,
        amount: paymentInfo.amount,
        accountHolder: paymentInfo.depositorName.trim(),
        note: paymentInfo.note,
      });

      onSuccess(result);
      onClose();
    } catch (error) {
      // 실패하면 모달을 닫지 않고 입력값을 그대로 둔다 (DB에서도 입금 저장과 확정이 함께 취소됨)
      showToast({
        message: getConfirmReservationErrorMessage(error),
        iconType: 'error'
      });
    } finally {
      // 성공·실패·예외 어느 경로로 끝나도 스피너를 반드시 해제한다
      hideSpinner();
    }
  };

  // 모달 닫기
  const handleClose = () => {
    if (confirmMutation.isPending) return; // 처리 중에는 닫기 방지
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Modal onClose={handleClose}>
      <div className="space-y-6">
        {/* 제목 */}
        <div className="text-center mb-6">
          <h2 className={`text-xl font-bold ${theme === 'neon' ? 'text-cyan-400' : theme === 'dark' ? 'text-gray-100' : 'text-gray-800'}`}>
            입금 정보 입력
          </h2>
        </div>

        {/* 예매 정보 표시 */}
        <ReservationInfo
            reservation={reservation}
            getUserName={getUserName}
            getEventName={getEventName}
            ticketPrice={ticketPrice}
        />

        {/* 좌석 현황 정보 */}
        {eventData && (
          <div className="space-y-3">
            <ReservationSeatInfo
              seatCapacity={eventData.seatCapacity}
              reservedQuantity={eventData.reservedQuantity}
              remainingQuantity={eventData.remainingQuantity}
              theme={theme}
            />
          </div>
        )}

        {/* 입금 받은 정보 입력 폼 */}
        <PaymentForm
            paymentInfo={paymentInfo}
            onPaymentInfoChange={handleInputChange}
        />
      </div>

      {/* 액션 버튼 */}
      <div className={`flex justify-end gap-3 mt-6 pt-4 border-t ${theme === 'neon' ? 'border-gray-700' : theme === 'dark' ? 'border-gray-700' : 'border-gray-200'}`}>
        <Button
          padding="px-3 py-1.5 md:py-1"
          theme={theme === 'neon' ? 'neon' : theme === 'dark' ? 'dark' : 'normal'}
          onClick={handleClose}
          disabled={confirmMutation.isPending}
          className="font-semibold"
        >
          취소
        </Button>
        <Button
          padding="px-3 py-1.5 md:py-1"
          theme={theme === 'neon' ? 'neon' : theme === 'dark' ? 'dark' : 'dark'}
          onClick={handleSubmit}
          disabled={confirmMutation.isPending}
          reverse={theme === 'normal'}
          className="font-semibold"
        >
          {confirmMutation.isPending ? '저장 중...' : '저장 후 확정'}
        </Button>
      </div>
    </Modal>
  );
};

export default PaymentInfoModal;
