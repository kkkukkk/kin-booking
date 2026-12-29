'use client';

import clsx from 'clsx';
import CopyIconButton from '@/components/base/CopyIconButton';

const DepositAccountLine = ({
	bankName,
	accountNumber,
	accountHolder,
	theme,
}: {
	bankName: string;
	accountNumber: string;
	accountHolder: string;
	theme: string;
}) => {
	const mutedClass = clsx(
		"shrink-0 whitespace-nowrap text-xs font-normal",
		theme === "normal" ? "text-gray-500" :
			theme === "dark" ? "text-gray-300" :
				"text-gray-200"
	);

	return (
		<div className="text-sm">
			<div className={clsx(
				"text-xs font-medium uppercase tracking-wide mb-1 whitespace-nowrap shrink-0",
				theme === "normal" ? "text-gray-500" :
					theme === "dark" ? "text-gray-300" :
						"text-gray-200"
			)}>
				입금 계좌
			</div>
			<div className={clsx(
				"min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium",
				theme === "normal" ? "text-gray-700" : "text-white"
			)}>
				<span data-deposit-pair="bank" className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap">
					<span className={mutedClass}>은행</span>
					<span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{bankName}</span>
					<span aria-hidden="true" className={mutedClass}>·</span>
				</span>
				<span className="inline-flex items-center gap-1.5 whitespace-nowrap">
					<span data-deposit-pair="account" className="inline-flex items-center gap-1 whitespace-nowrap">
						<span className={mutedClass}>계좌</span>
						<span className="font-mono whitespace-nowrap">{accountNumber}</span>
					</span>
					<CopyIconButton
						iconOnly
						text={accountNumber}
						successMessage="계좌번호를 복사했어요"
						ariaLabel="계좌번호 복사"
						theme={theme}
					/>
					<span aria-hidden="true" className={mutedClass}>·</span>
				</span>
				<span data-deposit-pair="holder" className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap">
					<span className={mutedClass}>예금주</span>
					<span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{accountHolder}</span>
				</span>
			</div>
		</div>
	);
};

export default DepositAccountLine;
