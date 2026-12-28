/** 클립보드에 문자열을 복사한다. 성공하면 true, 실패하면 false */
export const copyTextToClipboard = async (text: string): Promise<boolean> => {
	if (typeof window === 'undefined') return false;

	if (navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// 권한 등으로 실패하면 아래 폴백을 시도한다
		}
	}

	// 폴백: 보이지 않는 textarea를 선택해 execCommand('copy')
	let textarea: HTMLTextAreaElement | null = null;
	try {
		textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		textarea.style.position = 'fixed';
		textarea.style.top = '0';
		textarea.style.left = '-9999px';
		document.body.appendChild(textarea);
		textarea.select();
		textarea.setSelectionRange(0, text.length);
		return document.execCommand('copy');
	} catch {
		return false;
	} finally {
		// 복사 도중 예외가 나도 임시 textarea를 DOM에 남기지 않는다
		if (textarea?.parentNode) {
			textarea.parentNode.removeChild(textarea);
		}
	}
};
