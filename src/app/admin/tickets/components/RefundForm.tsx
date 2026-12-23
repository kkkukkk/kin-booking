import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import Input from '@/components/base/Input';
import { PaymentTransaction } from '@/types/model/paymentTransaction';
import { ChangeEvent, useEffect, useState } from 'react';
import { initialAmountText, parseAmountInput, sanitizeAmountInput, syncAmountText } from '@/util/amountInput';

interface RefundFormProps {
    refundInfo: {
        refundAmount: number;
        refundBank: string;
        refundAccount: string;
        refundHolder: string;
        note: string;
    };
    onRefundInfoChange: (field: string, value: string | number) => void;
    paymentInfo: PaymentTransaction | null;
    /** 입력·저장 가능 여부: 입금 정보가 있거나, 입금 정보 없는 양도 묶음(공연 티켓 가격 대체 금액) */
    canInputRefund: boolean;
    defaultRefundAmount: number;
    isRefundable: boolean;
    /** 취소 신청 시각이 없어 환불 비율을 계산하지 못한 경우 */
    refundRateUnknown?: boolean;
}

const RefundForm = ({
    refundInfo,
    onRefundInfoChange,
    paymentInfo,
    canInputRefund,
    defaultRefundAmount,
    isRefundable,
    refundRateUnknown = false
}: RefundFormProps) => {
    const theme = useAppSelector((state: RootState) => state.theme.current);

    // 환불 금액 칸에 보이는 문자열. 빈 칸은 저장값 0과 같지만, 사용자가 직접 입력한 0은 '0'으로 보여준다.
    const [amountText, setAmountText] = useState(() => initialAmountText(refundInfo.refundAmount));

    // 기본값 재계산 등으로 바깥 금액이 바뀌면 표시를 맞춘다 (입력한 '0'은 유지)
    useEffect(() => {
        setAmountText(prev => syncAmountText(prev, refundInfo.refundAmount));
    }, [refundInfo.refundAmount]);

    if (!canInputRefund) {
        return (
            <div className={`${theme === 'neon' ? 'bg-red-950/20' : theme === 'dark' ? 'bg-red-950/20' : 'bg-red-50'} border ${theme === 'neon' ? 'border-red-400/50' : theme === 'dark' ? 'border-red-400/50' : 'border-red-200'} rounded-lg p-4`}>
                <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-red-300' : theme === 'dark' ? 'text-red-300' : 'text-red-700'} mb-2`}>입금 정보 없음</h3>
                <p className={`text-sm ${theme === 'neon' ? 'text-red-200' : theme === 'dark' ? 'text-red-200' : 'text-red-600'}`}>
                    이 예매에 대한 입금 정보가 없습니다. 환불을 위해서는 먼저 입금 정보를 확인해야 합니다.
                </p>
            </div>
        );
    }

    return (
        <div className={`${theme === 'neon' ? 'bg-gray-800' : theme === 'dark' ? 'bg-gray-800' : 'bg-gray-50'} rounded-lg p-4`}>
            <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} mb-3`}>
                환불 정보 입력
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 환불 은행 */}
                <div>
                    <label className={`block text-xs font-medium ${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} mb-2`}>
                        은행
                    </label>
                    <Input
                        type="text"
                        value={refundInfo.refundBank}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => onRefundInfoChange('refundBank', e.target.value)}
                        placeholder="환불 은행을 입력하세요"
                        className="w-full"
                    />
                </div>

                {/* 환불 예금주 */}
                <div>
                    <label className={`block text-xs font-medium ${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} mb-2`}>
                        이름
                    </label>
                    <Input
                        type="text"
                        value={refundInfo.refundHolder}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => onRefundInfoChange('refundHolder', e.target.value)}
                        placeholder="환불 예금주를 입력하세요"
                        className="w-full"
                    />
                </div>

                {/* 환불 계좌번호 */}
                <div>
                    <label className={`block text-xs font-medium ${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} mb-2`}>
                        계좌번호
                    </label>
                    <Input
                        type="text"
                        value={refundInfo.refundAccount}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => onRefundInfoChange('refundAccount', e.target.value)}
                        placeholder="환불 계좌번호를 입력하세요"
                        className="w-full"
                    />
                </div>

                {/* 환불 금액 */}
                <div>
                    <label className={`block text-xs font-medium ${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} mb-2`}>
                        환불 금액
                    </label>
                    <Input
                        type="text"
                        value={amountText}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => {
                            const value = sanitizeAmountInput(e.target.value);
                            setAmountText(value);
                            // 빈 칸은 기존처럼 0으로 본다
                            onRefundInfoChange('refundAmount', parseAmountInput(value));
                        }}
                        onBlur={(e: ChangeEvent<HTMLInputElement>) => {
                            // 포커스를 잃었을 때 빈 값이면 0으로 설정
                            if (e.target.value === '') {
                                onRefundInfoChange('refundAmount', 0);
                            }
                        }}
                        placeholder={`환불 정책에 따른 금액: ${defaultRefundAmount.toLocaleString()}원`}
                        className="w-full"
                    />
                    {!paymentInfo && (
                        <div className={`mt-1 text-xs ${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>
                            * 입금 정보가 없어 금액을 자동으로 채우지 않았습니다. placeholder의 정책 금액(공연 티켓 가격 기준)을 참고해 직접 입력해주세요.
                        </div>
                    )}
                    {!isRefundable && (
                        <div className={`mt-1 text-xs ${theme === 'neon' ? 'text-amber-300' : theme === 'dark' ? 'text-amber-300' : 'text-amber-600'}`}>
                            {refundRateUnknown
                                ? '* 취소 신청 시각이 없어 환불 비율을 계산하지 못했습니다. 금액을 직접 입력해주세요.'
                                : '* 정책상 환불 기간이 지났습니다.'}
                        </div>
                    )}
                </div>

                {/* 메모 */}
                <div className="md:col-span-2">
                    <label className={`block text-xs font-medium ${theme === 'neon' ? 'text-gray-400' : theme === 'dark' ? 'text-gray-400' : 'text-gray-600'} mb-2`}>
                        메모
                    </label>
                    <Input
                        type="text"
                        value={refundInfo.note}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => onRefundInfoChange('note', e.target.value)}
                        placeholder="환불 사유나 기타 메모를 입력하세요"
                        className="w-full"
                    />
                </div>
            </div>
        </div>
    );
};

export default RefundForm;
