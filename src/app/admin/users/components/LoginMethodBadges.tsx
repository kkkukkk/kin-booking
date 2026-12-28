'use client';

import clsx from 'clsx';
import { LOGIN_PROVIDER_LABEL, LoginMethodSummary, LoginProvider } from '@/util/loginMethod';

interface LoginMethodBadgesProps {
	summary: LoginMethodSummary;
	theme: string;
}

const badgeBase = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap';

const providerClass = (provider: LoginProvider, theme: string) => {
	if (provider === 'kakao') return 'bg-[#FEE500] text-[#191919]';
	if (theme === 'normal') return 'bg-gray-100 text-gray-800 border border-gray-300';
	if (theme === 'neon') return 'bg-black/40 text-cyan-300 border border-cyan-400/60';
	return 'bg-gray-700 text-gray-200 border border-gray-600';
};

const unverifiedClass = (theme: string) => {
	if (theme === 'normal') return 'bg-red-100 text-red-800 border border-red-300';
	if (theme === 'neon') return 'bg-red-900/30 text-red-300 border border-red-500';
	return 'bg-red-900/30 text-red-300 border border-red-600';
};

const LoginMethodBadges = ({ summary, theme }: LoginMethodBadgesProps) => {
	if (summary.unknown || summary.providers.length === 0) {
		return <span className="text-sm text-gray-400">-</span>;
	}

	return (
		<div className="flex flex-wrap items-center gap-1">
			{summary.providers.map((provider, index) => (
				<span key={provider} className="inline-flex items-center gap-1">
					{index > 0 && <span className="text-xs text-gray-400">·</span>}
					<span className={clsx(badgeBase, providerClass(provider, theme))}>{LOGIN_PROVIDER_LABEL[provider]}</span>
				</span>
			))}
			{summary.unverifiedEmailOnly && (
				<span className={clsx(badgeBase, unverifiedClass(theme))}>미인증</span>
			)}
		</div>
	);
};

export default LoginMethodBadges;
