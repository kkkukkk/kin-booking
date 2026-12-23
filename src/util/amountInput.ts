/**
 * 금액 입력 칸의 표시 문자열 처리 (순수 함수).
 *
 * 저장되는 값은 숫자이고, 빈 칸은 기존처럼 0으로 본다.
 * 다만 "사용자가 0을 직접 입력한 상태"와 "빈 칸(묵시적 0)"은 화면에서 구분해야 하므로
 * 입력 칸이 보여줄 문자열을 따로 다룬다.
 */

/** 입력값에서 숫자 이외 문자를 제거한다. */
export const sanitizeAmountInput = (raw: string): string => raw.replace(/[^0-9]/g, '');

/** 입력 문자열 → 저장할 숫자. 빈 문자열(또는 숫자가 없음)은 0 */
export const parseAmountInput = (text: string): number => {
	const digits = sanitizeAmountInput(text);
	return digits ? Number(digits) : 0;
};

/**
 * 바깥(부모) 금액이 바뀌었을 때 입력 칸 문자열을 맞춘다.
 * 지금 문자열이 나타내는 금액이 바깥 금액과 같으면(예: 사용자가 입력한 '0'과 바깥 0) 사용자가 입력한 모양을 유지한다.
 */
export const syncAmountText = (currentText: string, externalAmount: number): string => {
	if (parseAmountInput(currentText) === externalAmount) return currentText;
	return externalAmount === 0 ? '' : String(externalAmount);
};

/** 처음 표시할 문자열. 0은 기존처럼 빈 칸으로 보여주고 placeholder를 드러낸다. */
export const initialAmountText = (amount: number): string => (amount === 0 ? '' : String(amount));
