'use client';

import clsx from 'clsx';
import useToast from '@/hooks/useToast';
import { copyTextToClipboard } from '@/util/clipboard';

const CopyIconButton = ({
	text,
	successMessage,
	ariaLabel,
	theme,
	iconOnly = false,
}: {
	text: string;
	successMessage: string;
	ariaLabel: string;
	theme: string;
	iconOnly?: boolean;
}) => {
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
			aria-label={ariaLabel}
			className={clsx(
				'inline-flex h-[28px] w-[32px] shrink-0 self-center items-center justify-center p-0 rounded border transition-colors cursor-pointer',
				theme === 'normal'
					? 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
					: theme === 'neon'
						? 'border-cyan-400/60 bg-black/40 text-cyan-300 hover:bg-cyan-400/10'
						: 'border-gray-500 bg-gray-800 text-gray-200 hover:bg-gray-700',
			)}
		>
			<svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
				<rect x="9" y="9" width="13" height="13" rx="2" />
				<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
			</svg>
			{!iconOnly && '복사'}
		</button>
	);
};

export default CopyIconButton;
