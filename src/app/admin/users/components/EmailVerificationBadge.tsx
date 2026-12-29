'use client';

import clsx from 'clsx';

interface EmailVerificationBadgeProps {
	verified: boolean;
	unverifiedLabel?: '미인증' | '미완료';
	theme: string;
}

const EmailVerificationBadge = ({ verified, theme, unverifiedLabel = '미인증' }: EmailVerificationBadgeProps) => (
	<span
		className={clsx(
			'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap border',
			verified
				? theme === 'normal'
					? 'bg-green-50 text-green-700 border-green-300'
					: 'bg-green-900/30 text-green-300 border-green-500/60'
				: theme === 'normal'
					? 'bg-orange-50 text-orange-700 border-orange-300'
					: 'bg-orange-900/30 text-orange-300 border-orange-500/60',
		)}
	>
		{verified ? '완료' : unverifiedLabel}
	</span>
);

export default EmailVerificationBadge;
