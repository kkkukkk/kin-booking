'use client';

import clsx from 'clsx';
import useToast from '@/hooks/useToast';
import { copyTextToClipboard } from '@/util/clipboard';

interface CopyButtonProps {
	/** 복사할 문자열 */
	text: string;
	/** 복사 성공 토스트 문구 */
	successMessage: string;
	/** 버튼에 보이는 글자 (기본 "복사") */
	label?: string;
	/** 스크린리더용 설명 */
	ariaLabel?: string;
	theme: string;
	className?: string;
}

const CopyButton = ({
	text,
	successMessage,
	label = '복사',
	ariaLabel,
	theme,
	className,
}: CopyButtonProps) => {
	const { showToast } = useToast();

	const handleCopy = async () => {
		const ok = await copyTextToClipboard(text);
		if (ok) {
			showToast({ message: successMessage, iconType: 'success', autoCloseTime: 2000 });
		} else {
			showToast({ message: '복사하지 못했어요. 길게 눌러 직접 복사해 주세요.', iconType: 'error', autoCloseTime: 3000 });
		}
	};

	return (
		<button
			type="button"
			onClick={handleCopy}
			aria-label={ariaLabel ?? `${label}하기`}
			className={clsx(
				'inline-flex items-center justify-center shrink-0 min-h-[44px] min-w-[44px] px-2.5 rounded border text-xs font-semibold transition-colors cursor-pointer',
				theme === 'normal'
					? 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
					: theme === 'neon'
						? 'border-cyan-400/60 bg-black/40 text-cyan-300 hover:bg-cyan-400/10'
						: 'border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-700',
				className,
			)}
		>
			{label}
		</button>
	);
};

export default CopyButton;
