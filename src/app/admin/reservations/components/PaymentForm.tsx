import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import Input from '@/components/base/Input';
import { ChangeEvent, useEffect, useState } from 'react';
import { initialAmountText, parseAmountInput, sanitizeAmountInput, syncAmountText } from '@/util/amountInput';

interface PaymentFormProps {
    paymentInfo: {
        depositorName: string;
        amount: number;
        note: string;
    };
    onPaymentInfoChange: (field: string, value: string | number) => void;
}

const PaymentForm = ({
    paymentInfo,
    onPaymentInfoChange,
}: PaymentFormProps) => {
    const theme = useAppSelector((state: RootState) => state.theme.current);

    // 금액 칸에 보이는 문자열. 빈 칸은 저장값 0과 같지만, 사용자가 직접 입력한 0은 '0'으로 보여준다.
    const [amountText, setAmountText] = useState(() => initialAmountText(paymentInfo.amount));

    // 바깥 금액이 바뀌면 표시를 맞춘다 (입력한 '0'은 유지)
    useEffect(() => {
        setAmountText(prev => syncAmountText(prev, paymentInfo.amount));
    }, [paymentInfo.amount]);

    return (
        <div className="space-y-3 md:space-y-4">
            <h3 className={`font-semibold text-sm ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'}`}>입금 받은 정보</h3>
            
            {/* 모바일: 세로 배치, 데스크톱: 2열 배치 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                <div>
                    <label className={`block text-sm font-medium ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} mb-1`}>
                        입금자 *
                    </label>
                    <Input
                        theme={theme}
                        value={paymentInfo.depositorName}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => onPaymentInfoChange('depositorName', e.target.value)}
                        placeholder="입금자를 입력하세요"
                        className="w-full"
                    />
                </div>
                
                <div>
                    <label className={`block text-sm font-medium ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} mb-1`}>
                        금액 *
                    </label>
                    <Input
                        theme={theme}
                        type="text"
                        value={amountText}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => {
                            const value = sanitizeAmountInput(e.target.value);
                            setAmountText(value);
                            // 빈 칸은 기존처럼 0으로 본다
                            onPaymentInfoChange('amount', parseAmountInput(value));
                        }}
                        placeholder="입금 금액을 입력하세요"
                        className="w-full"
                    />
                </div>
            </div>

            <div>
                <label className={`block text-sm font-medium ${theme === 'neon' ? 'text-gray-300' : theme === 'dark' ? 'text-gray-300' : 'text-gray-700'} mb-1`}>
                    메모
                </label>
                <Input
                    theme={theme}
                    value={paymentInfo.note}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => onPaymentInfoChange('note', e.target.value)}
                    placeholder="입금 관련 추가 메모를 입력하세요 (선택사항)"
                    className="w-full"
                />
            </div>
        </div>
    );
};

export default PaymentForm;
