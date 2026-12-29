import { ButtonHTMLAttributes, forwardRef } from 'react';
import clsx from 'clsx';
import Button from '@/components/base/Button';
import { Theme } from '@/types/ui/theme';

interface LinkFindButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	appearance?: 'link' | 'action';
	theme?: Theme;
}

/** 연동 카드 안의 이동용 밑줄 링크와 실행용 다크 버튼. */
const LinkFindButton = forwardRef<HTMLButtonElement, LinkFindButtonProps>(
	({ appearance = 'link', theme = 'normal', className, type = 'button', ...rest }, ref) => {
		if (appearance === 'action') {
			const buttonProps: ButtonHTMLAttributes<HTMLButtonElement> & { ref: typeof ref } = { ...rest, ref };
			return (
				<Button
					{...buttonProps}
					type={type}
					variant="default"
					theme="dark"
					width="w-full"
					fontSize="text-sm md:text-base font-semibold"
					padding="px-2 py-1.5"
					className={clsx('m-0 text-center no-underline', className)}
				/>
			);
		}
		return (
			<button
				{...rest}
				ref={ref}
				type={type}
				className={clsx(
					'm-0 w-full min-h-[44px] px-2 py-2 inline-flex items-center justify-center text-sm text-center underline underline-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
					theme === 'normal'
						? 'text-green-700'
						: theme === 'neon'
							? 'text-[var(--neon-pink)] [text-shadow:0_0_8px_currentColor]'
							: 'text-green-400',
					className,
				)}
			/>
		);
	},
);
LinkFindButton.displayName = 'LinkFindButton';

export default LinkFindButton;
