'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useCreatePaymentTransaction, usePaymentTransactionsByReservationId } from '@/hooks/api/usePaymentTransactions';
import { useReservations } from '@/hooks/api/useReservations';
import { useRefundRequestMappingByReservation } from '@/hooks/api/useRefundRequestMapping';
import { useHasTransferRecordForTicketGroup } from '@/hooks/api/useTicketTransferHistory';
import { useRefundAccountByUserId } from '@/hooks/api/useRefundAccounts';
import { TicketGroupDto } from '@/types/dto/ticket';
import Modal from '@/components/Modal';
import { WarningIcon } from '@/components/icon/AlertIcons';
import Button from '@/components/base/Button';

import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import useToast from '@/hooks/useToast';
import { useAlert } from '@/providers/AlertProvider';
import { useSpinner } from '@/hooks/useSpinner';
import { useAppUserId } from '@/hooks/api/useCanonicalUser';
import { DEFAULT_REFUND_POLICY } from '@/types/refund';
import {
    calculateTicketRefundBreakdown,
    describeRefundRate,
    describeRefundTiming,
    formatRequestTime,
    resolveRefundUnitPrice,
} from '@/util/refundPrice';

// 분리된 컴포넌트들
import RefundAmountInfo from './RefundAmountInfo';
import RefundForm from './RefundForm';
import TicketComparisonInfo from './TicketComparisonInfo';
import { getPermissionErrorMessage } from '@/util/permissionError';
import { kstCalendarDayDiff } from '@/util/kstDateTime';
import { useAdminAuth } from '@/hooks/useAdminAuth';

interface RefundInfoModalProps {
    isOpen: boolean;
    onClose: () => void;
    ticketGroup: TicketGroupDto;
    onSuccess: () => void;
}

const RefundInfoModal = ({
    isOpen,
    onClose,
    ticketGroup,
    onSuccess,
}: RefundInfoModalProps) => {
    const theme = useAppSelector((state: RootState) => state.theme.current);
    const { showToast } = useToast();
    const { showAlert } = useAlert();
    const { showSpinner, hideSpinner } = useSpinner();
    const { appUserId } = useAppUserId();
    // 환불(취소 승인)은 MASTER/MANAGER만. 역할 조회 중에는 허용하지 않는다.
    const { isLoading: authLoading, isMasterOrManager } = useAdminAuth();
    const canRefund = !authLoading && isMasterOrManager;

    // 거래 이력 생성 뮤테이션
    const createTransactionMutation = useCreatePaymentTransaction();

    // 입금 이력 조회 (모달이 열려 있을 때만 조회해 열 때마다 새로 불러온다)
    const {
        data: paymentTransactions,
        isFetched: isPaymentFetched,
        isFetching: isPaymentFetching,
        isError: isPaymentError,
        refetch: refetchPayments,
    } = usePaymentTransactionsByReservationId(isOpen ? ticketGroup.reservationId : '');

    // 예매 정보 조회 (이벤트 정보와 사용자 정보 포함)
    const {
        data: reservationData,
        isFetched: isReservationFetched,
        isFetching: isReservationFetching,
        isError: isReservationError,
        refetch: refetchReservation,
    } = useReservations({
        id: ticketGroup.reservationId,
        page: 1,
        size: 1
    });

    const reservationInfo = reservationData?.data?.[0];
    
    // 이벤트 정보 reservationData에서 가져옴 (JOIN된 데이터)
    const eventInfo = reservationInfo?.events;

    // 취소 신청 시 사용자가 고른 환불계좌 매핑 조회 (매핑은 모든 취소 신청에서 생성됨)
    const {
        data: refundRequestMapping,
        isFetched: isMappingFetched,
        isFetching: isMappingFetching,
        isError: isMappingError,
        refetch: refetchMapping,
    } = useRefundRequestMappingByReservation(
        ticketGroup.reservationId,
        ticketGroup.ownerId,
        ticketGroup.eventId,
        ticketGroup.isTransferred,
        isOpen,
    );

    // 환불계좌 정보 조회: 취소 신청 때 저장된 매핑 계좌만 사용한다 (최근 계좌 폴백 없음)
    const {
        data: refundAccounts,
        isFetched: isRefundAccountsFetched,
        isFetching: isRefundAccountsFetching,
        isError: isRefundAccountsError,
        refetch: refetchRefundAccounts,
    } = useRefundAccountByUserId(isOpen ? ticketGroup.ownerId : undefined);
    const mappedRefundAccount = refundRequestMapping
        ? refundAccounts?.find(account => account.id === refundRequestMapping.refundAccountId)
        : undefined;
    const refundAccount = mappedRefundAccount;

    const isRefundDataFetching = isPaymentFetching || isReservationFetching || isMappingFetching || isRefundAccountsFetching;
    const isRefundDataFetched = isPaymentFetched && isReservationFetched && isMappingFetched && isRefundAccountsFetched;
    const isRefundDataError = isPaymentError || isReservationError || isMappingError || isRefundAccountsError;
    // 이번 열림에서 첫 조회가 끝났는지. 끝나기 전에는 로딩, 실패하면 오류와 다시 시도를 보여 주고 저장을 막는다.
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const initializedRef = useRef(false);
    const isRefundDataLoading = isOpen && !hasLoadedOnce && !isRefundDataError;
    const isSaveBlocked = !hasLoadedOnce || isRefundDataFetching || isRefundDataError;

    const handleRetryRefundData = () => {
        void refetchPayments();
        void refetchReservation();
        void refetchMapping();
        void refetchRefundAccounts();
    };

    // 입금 정보 (가장 최근 payment 타입)
    const paymentInfo = paymentTransactions?.find(t => t.paymentType === 'payment');

    // 양도 기록이 있는 티켓인지 확인: 양도 시 남는 ticket.transferred_at 또는 ticket_transfer_history 기준
    // (예매자 ≠ 현재 소유자 기준은 되돌려 양도 시 일반으로 보이고, 환불 매핑은 모든 취소 신청에 생겨서 쓰지 않음)
    const { data: hasTransferRecord } = useHasTransferRecordForTicketGroup(
        ticketGroup.eventId,
        ticketGroup.reservationId,
        ticketGroup.ownerId,
        ticketGroup.isTransferred,
        ticketGroup.status
    );
    const isTransferredTicket = !!hasTransferRecord;

    // 취소 신청 시각 (ticket.cancel_requested_at, 묶음에서 가장 이른 값). 없으면 환불 비율을 정하지 않는다
    // 대표 신청 시각 (묶음에서 가장 이른 값). 모든 티켓에 신청 시각이 없을 때만 null
    const cancelRequestedAt = ticketGroup.cancelRequestedAt;
    // 환불 비율 일수: 경과 24시간이 아니라 KST 달력 날짜 차이 (공연일 KST 날짜 − 신청일 KST 날짜)
    const daysUntilEvent = cancelRequestedAt
        ? kstCalendarDayDiff(cancelRequestedAt, ticketGroup.eventDate)
        : null;

    // 환불 단가: 일반 티켓은 입금액 ÷ 예매 수량, 양도받은 티켓은 원 결제 단가(없으면 공연 티켓 가격으로 대체)
    const eventTicketPrice = eventInfo?.ticketPrice || 0;
    const { unitPrice, source: unitPriceSource } = resolveRefundUnitPrice({
        isTransferred: isTransferredTicket,
        paidAmount: paymentInfo ? paymentInfo.amount : null,
        reservedQuantity: reservationInfo?.quantity ?? 0,
        eventTicketPrice,
    });

    // 환불 정책에 따른 금액: 티켓마다 자기 신청 시각(KST 날짜) 기준 비율로 계산해 합산한다.
    // 묶음 안에서 신청일이 다르면 가장 이른 신청 시각 하나로 계산하지 않는다.
    const refundBreakdown = calculateTicketRefundBreakdown({
        cancelRequestedAts: ticketGroup.cancelRequestedAts ?? [cancelRequestedAt],
        eventDate: ticketGroup.eventDate,
        unitPrice,
        ticketCount: ticketGroup.ticketCount,
    });
    const defaultRefundAmount = refundBreakdown.total;
    // 신청 시각이 없는 티켓이 있으면 그 티켓은 0원이라 관리자가 확인해야 한다
    const refundRateUnknown = refundBreakdown.hasUnknown;

    // 입금 정보 없이도 환불 정보를 입력·저장할 수 있는 경우: 양도 묶음(공연 티켓 가격 대체 금액 사용)
    const isFallbackWithoutPayment = !paymentInfo && isTransferredTicket;
    const canInputRefund = !!paymentInfo || isFallbackWithoutPayment;

    // 기본값 설정
    const getDefaultValues = React.useCallback(() => {
        // 금액은 환불 정책(입금 정보 기준 단가, 양도 티켓은 입금 정보가 없을 때 공연 가격)으로 계산하고,
        // 계좌 정보는 양도 여부와 관계없이 매핑된 환불계좌를 사용.
        // 입금 정보가 없으면 입력값은 0(빈칸)으로 두고 정책 금액은 placeholder로만 보여준다
        return {
            refundAmount: paymentInfo ? defaultRefundAmount : 0,
            refundBank: refundAccount?.bankName || '',
            refundAccount: refundAccount?.accountNumber || '',
            refundHolder: refundAccount?.accountHolder || '',
            note: '',
        };
    }, [refundAccount, defaultRefundAmount, paymentInfo]);

    // 환불 가능 여부 확인
    const isRefundable = defaultRefundAmount > 0;

    // 환불 정보 상태
    const [refundInfo, setRefundInfo] = useState(getDefaultValues());

    // 모달을 닫으면 다음 열림을 위해 초기화한다.
    useEffect(() => {
        if (isOpen) return;
        initializedRef.current = false;
        setHasLoadedOnce(false);
        setRefundInfo({
            refundAmount: 0,
            refundBank: '',
            refundAccount: '',
            refundHolder: '',
            note: '',
        });
    }, [isOpen]);

    // 처음 조회가 끝난 뒤 한 번만 채운다. 이후 refetch로 관리자가 고친 값을 덮어쓰지 않는다.
    useEffect(() => {
        if (!isOpen || initializedRef.current) return;
        if (isRefundDataError || isRefundDataFetching || !isRefundDataFetched) return;
        initializedRef.current = true;
        setRefundInfo(getDefaultValues());
        setHasLoadedOnce(true);
    }, [isOpen, isRefundDataError, isRefundDataFetching, isRefundDataFetched, getDefaultValues]);

    // 입력 핸들러
    const handleInputChange = (field: string, value: string | number) => {
        setRefundInfo(prev => ({ ...prev, [field]: value }));
    };

    // 환불 정보 저장
    const handleSubmit = async () => {
        if (!canRefund) return;
        if (isSaveBlocked) return;
        // 유효성 검사
        if (!refundInfo.refundBank.trim()) {
            showToast({ message: '환불 은행을 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
            return;
        }
        if (!refundInfo.refundAccount.trim()) {
            showToast({ message: '환불 계좌를 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
            return;
        }
        if (!refundInfo.refundHolder.trim()) {
            showToast({ message: '환불 받는 사람을 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
            return;
        }
        if (refundInfo.refundAmount < 0) {
            showToast({ message: '환불 금액은 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
            return;
        }
        // 입금 정보가 없는 묶음은 정책 금액이 확정값이 아니므로 0원 저장을 막고 직접 입력하게 한다
        if (!paymentInfo && refundInfo.refundAmount <= 0) {
            showToast({ message: '입금 정보가 없어 환불 금액을 직접 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
            return;
        }

        // 저장 전 확인 alert
        const confirmed = await showAlert({
            type: 'confirm',
            title: '환불 정보 저장 확인',
            message: `다음 환불 정보를 저장하시겠습니까?\n\n` +
                    `환불 금액: ${refundInfo.refundAmount.toLocaleString()}원\n` +
                    `환불 은행: ${refundInfo.refundBank}\n` +
                    `환불 계좌: ${refundInfo.refundAccount}\n` +
                    `환불 예금주: ${refundInfo.refundHolder}\n` +
                    `${refundInfo.note ? `메모: ${refundInfo.note}\n` : ''}` +
                    `\n* 저장 후에는 수정이 불가능합니다.`,
        });

        if (!confirmed) {
            return;
        }

        if (!appUserId) {
            showToast({
                message: '로그인 정보를 찾을 수 없습니다. 다시 로그인해주세요.',
                iconType: 'error',
                autoCloseTime: 3000
            });
            return;
        }

        showSpinner();

        try {
            await createTransactionMutation.mutateAsync({
                reservationId: ticketGroup.reservationId,
                userId: ticketGroup.ownerId,
                eventId: ticketGroup.eventId,
                paymentType: 'refund',
                amount: refundInfo.refundAmount,
                bankName: refundInfo.refundBank,
                accountNumber: refundInfo.refundAccount,
                accountHolder: refundInfo.refundHolder,
                note: refundInfo.note,
                operatorId: appUserId,
            });

            onSuccess();
            onClose();
        } catch (error) {
            showToast({
                message: getPermissionErrorMessage(error) ?? `환불 정보 저장에 실패했습니다: ${error instanceof Error ? error.message : '알 수 없는 오류'}`,
                iconType: 'error'
            });
        } finally {
            hideSpinner();
        }
    };

    // 모달 닫기
    const handleClose = () => {
        if (createTransactionMutation.isPending) return; // 처리 중에는 닫기 방지
        onClose();
    };

    if (!isOpen || !canRefund) return null;

    return (
        <Modal onClose={handleClose}>
            <div className="space-y-6 md:min-w-lg">
                {/* 제목 */}
                <div className="text-center mb-6">
                    <h2 className={`text-xl font-bold ${theme === 'neon' ? 'text-cyan-400' : theme === 'dark' ? 'text-gray-100' : 'text-gray-800'}`}>
                        환불 정보 입력
                    </h2>
                </div>

                {isRefundDataLoading && (
                    <p className="text-sm text-center opacity-70 py-4" role="status">환불 계좌 정보를 불러오는 중...</p>
                )}
                {isRefundDataError && (
                    <div className="rounded-lg border-2 border-red-500/50 bg-red-600/15 p-3 space-y-2" role="alert">
                        <p className="font-bold text-sm text-red-500">환불 계좌 정보를 불러오지 못했습니다.</p>
                        <Button
                            theme={theme === 'neon' ? 'neon' : theme === 'dark' ? 'dark' : 'normal'}
                            onClick={handleRetryRefundData}
                            disabled={isRefundDataFetching}
                            padding="px-3 py-1.5 md:py-1"
                        >
                            다시 시도
                        </Button>
                    </div>
                )}

                {/* 티켓 정보 비교 표시 */}
                <TicketComparisonInfo
                    reservationInfo={reservationInfo || null}
                    ticketGroup={ticketGroup}
                />

                {/* 금액 정보 표시 */}
                <RefundAmountInfo
                    ticketCount={ticketGroup.ticketCount}
                    unitPrice={unitPrice}
                    unitPriceSource={unitPriceSource}
                    eventTicketPrice={eventTicketPrice}
                    paymentInfo={paymentInfo || null}
                    defaultRefundAmount={defaultRefundAmount}
                    isFallbackWithoutPayment={isFallbackWithoutPayment}
                    reservedQuantity={reservationInfo?.quantity}
                />

                {/* 환불 정책 정보 표시 */}
                <div className={`${theme === 'neon' ? 'bg-amber-950/20' : theme === 'dark' ? 'bg-amber-950/20' : 'bg-amber-50'} border ${theme === 'neon' ? 'border-amber-400/50' : theme === 'dark' ? 'border-amber-400/50' : 'border-amber-200'} rounded-lg p-4 space-y-2`}>
                    <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-amber-200' : theme === 'dark' ? 'text-amber-200' : 'text-amber-800'} mb-2`}>환불 정책 기준</h3>
                    {!refundBreakdown.hasDifferentRates ? (
                        <div className="text-sm space-y-1">
                            <div className="flex justify-between">
                                <span className={`${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>취소 신청 시점 기준</span>
                                <span className={`font-medium ${theme === 'neon' ? 'text-amber-200' : theme === 'dark' ? 'text-amber-200' : 'text-amber-700'}`}>
                                    {describeRefundTiming(daysUntilEvent)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className={`${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>적용 환불 비율</span>
                                <span className={`font-medium ${theme === 'neon' ? 'text-amber-200' : theme === 'dark' ? 'text-amber-200' : 'text-amber-700'}`}>
                                    {daysUntilEvent === null
                                        ? '확인 불가 (신청 시각 없음)'
                                        : daysUntilEvent < DEFAULT_REFUND_POLICY.cancelableUntil
                                            ? '환불 불가'
                                            : (() => {
                                                const refundRate = DEFAULT_REFUND_POLICY.refundRates.find(rate => daysUntilEvent >= rate.daysBefore);
                                                return refundRate ? `${refundRate.rate}%` : '환불 불가';
                                            })()}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="text-sm space-y-2">
                            <p className={`text-xs ${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>
                                티켓마다 취소 신청 시점이 달라 티켓별로 환불 비율을 적용했습니다.
                            </p>
                            {refundBreakdown.groups.map((group, index) => (
                                <div key={index} className="flex justify-between gap-2">
                                    <span className={`${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>
                                        {group.ticketCount}장 · {formatRequestTime(group.cancelRequestedAt)} · {describeRefundTiming(group.daysUntilEvent)}
                                    </span>
                                    <span className={`font-medium whitespace-nowrap ${theme === 'neon' ? 'text-amber-200' : theme === 'dark' ? 'text-amber-200' : 'text-amber-700'}`}>
                                        {describeRefundRate(group)} · {group.amount.toLocaleString()}원
                                    </span>
                                </div>
                            ))}
                            <div className={`flex justify-between pt-1 border-t ${theme === 'neon' ? 'border-amber-400/30' : theme === 'dark' ? 'border-amber-400/30' : 'border-amber-200'}`}>
                                <span className={`${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>합계 (티켓별 합산)</span>
                                <span className={`font-medium ${theme === 'neon' ? 'text-amber-200' : theme === 'dark' ? 'text-amber-200' : 'text-amber-700'}`}>
                                    {refundBreakdown.total.toLocaleString()}원
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* 입금 정보 (참고용): 입금 건이 있으면 입금자·금액·메모는 항상, 은행·계좌는 값이 있을 때만 */}
                {paymentInfo && (
                    <div className={`${theme === 'neon' ? 'bg-blue-950/20' : theme === 'dark' ? 'bg-blue-950/20' : 'bg-blue-50'} border ${theme === 'neon' ? 'border-blue-400/50' : theme === 'dark' ? 'border-blue-400/50' : 'border-blue-200'} rounded-lg p-4 space-y-2`}>
                        <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-blue-200' : theme === 'dark' ? 'text-blue-200' : 'text-blue-800'} mb-2`}>입금 정보 (참고용)</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-blue-400' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600'} text-xs mb-1`}>입금자</span>
                                <span className={`font-medium break-words`}>{paymentInfo.accountHolder || '-'}</span>
                            </div>
                            {paymentInfo.bankName && (
                                <div className="flex flex-col">
                                    <span className={`${theme === 'neon' ? 'text-blue-400' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600'} text-xs mb-1`}>입금 은행</span>
                                    <span className={`font-medium break-words`}>{paymentInfo.bankName}</span>
                                </div>
                            )}
                            {paymentInfo.accountNumber && (
                                <div className="flex flex-col">
                                    <span className={`${theme === 'neon' ? 'text-blue-400' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600'} text-xs mb-1`}>입금 계좌</span>
                                    <span className={`font-medium break-words`}>{paymentInfo.accountNumber}</span>
                                </div>
                            )}
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-blue-400' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600'} text-xs mb-1`}>입금 금액</span>
                                <span className={`font-medium`}>
                                    {paymentInfo.amount.toLocaleString()}원
                                </span>
                            </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-blue-200">
                            <span className={`${theme === 'neon' ? 'text-blue-400' : theme === 'dark' ? 'text-blue-400' : 'text-blue-600'} text-xs`}>메모: {paymentInfo.note || '-'}</span>
                        </div>
                    </div>
                )}

                {/* 매핑이 없는 옛 신청: 폼을 비워 두고 직접 입력하도록 안내 */}
                {hasLoadedOnce && !isRefundDataError && !mappedRefundAccount && (
                    <div className="rounded-lg border-2 border-red-500/50 bg-red-600/15 p-3 flex items-start gap-2" role="alert">
                        <WarningIcon className="w-5 h-5 shrink-0 text-red-500" />
                        <p className="font-bold text-sm text-red-500">신청 시 입력한 환불 계좌 기록이 없습니다. 직접 입력해 주세요.</p>
                    </div>
                )}

                {/* 일반 티켓 환불계좌 정보 표시 */}
                {!isTransferredTicket && refundAccount && (
                    <div className={`${theme === 'neon' ? 'bg-yellow-950/20' : theme === 'dark' ? 'bg-yellow-950/20' : 'bg-yellow-50'} border ${theme === 'neon' ? 'border-yellow-400/50' : theme === 'dark' ? 'border-yellow-400/50' : 'border-yellow-200'} rounded-lg p-4 space-y-2`}>
                        <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-yellow-200' : theme === 'dark' ? 'text-yellow-200' : 'text-yellow-800'} mb-2`}>
                            환불 계좌 정보
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-yellow-400' : theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600'} text-xs mb-1`}>환불 받는 사람</span>
                                <span className={`font-medium break-words`}>{refundAccount.accountHolder}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-yellow-400' : theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600'} text-xs mb-1`}>환불 은행</span>
                                <span className={`font-medium break-words`}>{refundAccount.bankName}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-yellow-400' : theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600'} text-xs mb-1`}>환불 계좌</span>
                                <span className={`font-medium break-words`}>{refundAccount.accountNumber}</span>
                            </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-yellow-200">
                            <span className={`${theme === 'neon' ? 'text-yellow-400' : theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600'} text-xs`}>
                                * 취소 신청 시 소유자가 입력한 환불계좌가 자동으로 입력되었습니다.
                            </span>
                        </div>
                    </div>
                )}

                {/* 환불계좌가 없는 일반 티켓 안내 메시지 */}
                {hasLoadedOnce && !isRefundDataError && !refundAccount && (
                    <div className={`${theme === 'neon' ? 'bg-red-950/20' : theme === 'dark' ? 'bg-red-950/20' : 'bg-red-50'} border ${theme === 'neon' ? 'border-red-400/50' : theme === 'dark' ? 'border-red-400/50' : 'border-red-200'} rounded-lg p-4 space-y-2`}>
                        <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-red-200' : theme === 'dark' ? 'text-red-200' : 'text-red-800'} mb-2`}>
                            환불계좌 정보 없음
                        </h3>
                        <div className="text-sm">
                            <span className={`${theme === 'neon' ? 'text-red-300' : theme === 'dark' ? 'text-red-300' : 'text-red-600'}`}>
                                * 사용자가 환불계좌 정보를 입력하지 않았습니다. 관리자가 직접 입력해주세요.
                            </span>
                        </div>
                    </div>
                )}

                {/* 양도된 티켓 환불계좌 정보 표시 */}
                {isTransferredTicket && refundAccount && (
                    <div className={`${theme === 'neon' ? 'bg-green-950/20' : theme === 'dark' ? 'bg-green-950/20' : 'bg-green-50'} border ${theme === 'neon' ? 'border-green-400/50' : theme === 'dark' ? 'border-green-400/50' : 'border-green-200'} rounded-lg p-4 space-y-2`}>
                        <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-green-200' : theme === 'dark' ? 'text-green-200' : 'text-green-800'} mb-2`}>
                            양도 티켓 환불 계좌
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-green-400' : theme === 'dark' ? 'text-green-400' : 'text-green-600'} text-xs mb-1`}>환불 받는 사람</span>
                                <span className={`font-medium break-words`}>{refundAccount.accountHolder}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-green-400' : theme === 'dark' ? 'text-green-400' : 'text-green-600'} text-xs mb-1`}>환불 은행</span>
                                <span className={`font-medium break-words`}>{refundAccount.bankName}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className={`${theme === 'neon' ? 'text-green-400' : theme === 'dark' ? 'text-green-400' : 'text-green-600'} text-xs mb-1`}>환불 계좌</span>
                                <span className={`font-medium break-words`}>{refundAccount.accountNumber}</span>
                            </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-green-200">
                            <span className={`${theme === 'neon' ? 'text-green-400' : theme === 'dark' ? 'text-green-400' : 'text-green-600'} text-xs`}>
                                * 양도받은 현재 소유자가 취소 신청 시 입력한 환불계좌(원 예매자 계좌 아님)가 자동으로 입력되었습니다.
                            </span>
                        </div>
                    </div>
                )}

                {/* 환불 정보 입력 폼 */}
                <RefundForm
                    refundInfo={refundInfo}
                    onRefundInfoChange={handleInputChange}
                    paymentInfo={paymentInfo || null}
                    canInputRefund={canInputRefund}
                    defaultRefundAmount={defaultRefundAmount}
                    isRefundable={isRefundable}
                    refundRateUnknown={refundRateUnknown}
                />
            </div>

            {/* 액션 버튼 */}
            <div className={`flex justify-end gap-3 mt-6 pt-4 border-t ${theme === 'neon' ? 'border-gray-700' : theme === 'dark' ? 'border-gray-700' : 'border-gray-200'}`}>
                <Button
                    theme={theme === 'neon' ? 'neon' : theme === 'dark' ? 'dark' : 'normal'}
                    onClick={handleClose}
                    disabled={createTransactionMutation.isPending}
                    padding="px-3 py-1.5 md:py-1"
                >
                    취소
                </Button>
                {canInputRefund && (
                    <Button
                        theme={theme === 'neon' ? 'neon' : theme === 'dark' ? 'dark' : 'dark'}
                        onClick={handleSubmit}
                        disabled={createTransactionMutation.isPending || isSaveBlocked}
                        reverse={theme === 'normal'}
                        padding="px-3 py-1.5 md:py-1"
                    >
                        {createTransactionMutation.isPending ? '저장 중...' : '저장'}
                    </Button>
                )}
            </div>
        </Modal>
    );
};

export default RefundInfoModal;
