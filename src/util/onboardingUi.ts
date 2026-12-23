import clsx from 'clsx';
import { Theme } from '@/types/ui/theme';

/** 온보딩 스텝 상단 안내 패널 — 테마별 대비 */
export const stepHeaderPanelClass = (theme?: Theme) =>
	clsx(
		'p-3 rounded-md mt-3 mb-6 border backdrop-blur-sm',
		theme === 'neon'
			? 'bg-emerald-500/10 border-emerald-400/35 shadow-[0_0_12px_rgba(119,255,153,0.12)]'
			: theme === 'dark'
				? 'bg-white/5 border-white/20'
				: 'bg-black/[0.03] border-black/10 shadow-sm',
	);

/** 스텝 안내 보조 문구 색 */
export const stepHintTextClass = (theme?: Theme) =>
	clsx(
		'text-sm',
		theme === 'neon' ? 'text-emerald-100/85' : theme === 'dark' ? 'text-gray-300' : 'text-gray-600',
	);

/** 체크/로그인과 맞춘 약한 패널 */
export const authSoftPanelClass = (theme?: Theme) =>
	clsx(
		'rounded-md px-4 py-4 border backdrop-blur-sm',
		theme === 'neon'
			? 'bg-emerald-500/10 border-emerald-400/25'
			: theme === 'dark'
				? 'bg-white/5 border-white/15'
				: 'bg-black/[0.03] border-black/10',
	);
