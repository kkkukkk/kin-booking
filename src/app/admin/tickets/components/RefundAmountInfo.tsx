import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import { PaymentTransaction } from '@/types/model/paymentTransaction';
import type { UnitPriceSource } from '@/util/refundPrice';

interface RefundAmountInfoProps {
    ticketCount: number;
    /** 환불 계산에 쓰는 실제 단가 (입금액 ÷ 예매 수량) */
    unitPrice: number;
    unitPriceSource: UnitPriceSource;
    /** 공연에 설정된 티켓 가격 (실제 단가와 다르면 보조 안내로만 표시) */
    eventTicketPrice: number;
    paymentInfo: PaymentTransaction | null;
    /** 환불 정책에 따른 금액 */
    defaultRefundAmount: number;
    /** 입금 정보 없는 양도 묶음: 공연 티켓 가격 대체 금액으로 입력·저장 가능 */
    isFallbackWithoutPayment: boolean;
    /** 예매 수량. 실제 결제 단가 근거(입금액 ÷ 예매 수량) 표시에 사용 */
    reservedQuantity?: number;
}

const RefundAmountInfo = ({
    ticketCount,
    unitPrice,
    unitPriceSource,
    eventTicketPrice,
    paymentInfo,
    defaultRefundAmount,
    isFallbackWithoutPayment,
    reservedQuantity,
}: RefundAmountInfoProps) => {
    const theme = useAppSelector((state: RootState) => state.theme.current);

    // 기준 금액은 실제 결제 단가 기준. 실제 단가를 알 수 없으면 공연 티켓 가격으로 대체해 보여준다
    const hasActualUnitPrice = unitPriceSource === 'payment';
    const baseUnitPrice = hasActualUnitPrice ? unitPrice : eventTicketPrice;
    const baseAmount = Math.round(baseUnitPrice * ticketCount);

    // 표시용 계산만 한다. 단가가 정수가 아니면 반올림하고 "약"을 붙이며, 차이도 반올림한 단가 기준이다.
    const roundedUnitPrice = Math.round(unitPrice);
    const unitPriceIsApproximate = hasActualUnitPrice && !Number.isInteger(unitPrice);
    const unitPriceDiffers = hasActualUnitPrice && eventTicketPrice > 0 && roundedUnitPrice !== eventTicketPrice;
    const paidAmount = paymentInfo?.amount;
    const canShowUnitPriceBasis = unitPriceDiffers
        && typeof paidAmount === 'number'
        && typeof reservedQuantity === 'number'
        && reservedQuantity > 0;
    const unitPriceGap = Math.abs(roundedUnitPrice - eventTicketPrice);
    const unitPriceGapWord = roundedUnitPrice < eventTicketPrice ? '적음' : '많음';
    const amberClass = theme === 'neon' || theme === 'dark' ? 'text-amber-300' : 'text-amber-700';

    return (
        <div className={`${theme === 'neon' ? 'bg-gray-800' : theme === 'dark' ? 'bg-gray-800' : 'bg-gray-50'} rounded-lg p-4`}>
            <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} mb-3`}>
                금액 정보
            </h3>
            
            {/* 첫 번째 줄: 기준 금액 */}
            <div className="mb-4">
                <div className="flex flex-col gap-2">
                    <span className={`${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} text-xs mb-1 font-medium`}>
                        {hasActualUnitPrice ? '기준 금액 (실제 결제 단가 기준)' : '기준 금액 (공연 티켓 가격 기준)'}
                    </span>
                    <span className={`${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} text-lg font-bold text-right`}>
                        {baseAmount.toLocaleString()}원
                    </span>
                    <span className={`${theme === 'neon' ? 'text-gray-500' : theme === 'dark' ? 'text-gray-500' : 'text-gray-500'} text-xs text-right`}>
                        {ticketCount}장 × {Math.round(baseUnitPrice).toLocaleString()}원
                    </span>
                    {canShowUnitPriceBasis && (
                        <>
                            <span className={`${amberClass} text-xs text-right`}>
                                실제 결제 단가 {unitPriceIsApproximate ? '약 ' : ''}{roundedUnitPrice.toLocaleString()}원 = 입금액 {paidAmount.toLocaleString()}원 ÷ 예매 {reservedQuantity}장
                            </span>
                            <span className={`${amberClass} text-xs text-right`}>
                                공연 티켓 가격 {eventTicketPrice.toLocaleString()}원보다 {unitPriceGap.toLocaleString()}원 {unitPriceGapWord}
                            </span>
                        </>
                    )}
                    {!hasActualUnitPrice && (
                        <span className={`${theme === 'neon' ? 'text-gray-500' : theme === 'dark' ? 'text-gray-500' : 'text-gray-500'} text-xs text-right`}>
                            실제 결제 단가를 알 수 없어 공연 티켓 가격으로 표시
                        </span>
                    )}
                </div>
            </div>
            
            {/* 연한 구분선 */}
            <div className={`${theme === 'neon' ? 'border-gray-600' : theme === 'dark' ? 'border-gray-600' : 'border-gray-200'} border-t mb-4`}></div>
            
            {/* 두 번째 줄: 입금 금액 / 환불해야 할 금액 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 입금 금액 */}
                <div className="flex flex-col gap-2">
                    <span className={`${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} text-xs mb-1 font-medium`}>
                        입금 금액
                    </span>
                    <span className={`${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} text-lg font-bold text-right`}>
                        {paymentInfo ? paymentInfo.amount.toLocaleString() : '입금 정보 없음'}
                    </span>
                </div>
                
                {/* 환불해야 할 금액 */}
                <div className="flex flex-col gap-2">
                    <span className={`${theme === 'neon' ? 'text-red-300' : theme === 'dark' ? 'text-red-300' : 'text-red-600'} text-xs mb-1 font-medium`}>
                        환불해야 할 금액
                    </span>
                    <span className={`${theme === 'neon' ? 'text-red-200' : theme === 'dark' ? 'text-red-200' : 'text-red-700'} text-lg font-bold text-right`}>
                        {paymentInfo ? defaultRefundAmount.toLocaleString() : '0'}원
                    </span>
                </div>
            </div>
            
            {/* 입금 정보 없음 안내 */}
            {!paymentInfo && (
                <div className={`mt-3 text-xs ${theme === 'neon' ? 'text-red-300' : theme === 'dark' ? 'text-red-300' : 'text-red-600'}`}>
                    {isFallbackWithoutPayment
                        ? `* 입금 정보가 없어 환불해야 할 금액을 확정할 수 없습니다. 공연 티켓 가격 기준 정책 금액은 ${defaultRefundAmount.toLocaleString()}원이며, 아래 입력란에 직접 입력해 저장할 수 있습니다.`
                        : '* 입금 정보가 없어 환불 처리가 불가능합니다.'}
                </div>
            )}
        </div>
    );
};

export default RefundAmountInfo;
