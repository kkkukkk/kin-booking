'use client';

import clsx from 'clsx';

const AnonymizedBadge = ({ theme, className }: { theme: string; className?: string }) => (
	<span
		className={clsx(
			'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap',
			theme === 'normal'
				? 'bg-gray-200 text-gray-700 border border-gray-300'
				: theme === 'neon'
					? 'bg-gray-900 text-gray-200 border border-gray-500'
					: 'bg-gray-800 text-gray-300 border border-gray-600',
			className,
		)}
	>
		익명화 완료
	</span>
);

export default AnonymizedBadge;
