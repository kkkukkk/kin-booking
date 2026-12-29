'use client'

import React, { useState, useEffect, useRef } from 'react';
import Modal from '@/components/Modal';
import { WarningIcon } from '@/components/icon/AlertIcons';
import { Theme } from '@/types/ui/theme';
import Input from '@/components/base/Input';
import Button from '@/components/base/Button';
import { RefundAccount } from '@/types/model/refundAccount';
import useToast from '@/hooks/useToast';
import { SHARED_REFUND_ACCOUNT_NOTICE } from '@/util/refundAccountNotice';
import clsx from 'clsx';

export interface RefundAccountModalProps {
	isOpen: boolean;
	onClose: () => void;
	onSubmit: (accountInfo: { bankName: string; accountNumber: string; accountHolder: string; id?: string }) => void;
	/** 미리 채울 최근 환불 계좌. 없으면 빈 폼 */
	prefillAccount?: RefundAccount | null;
	/** 최근 계좌를 아직 조회하는 중인지 */
	isPrefillLoading?: boolean;
	isSubmitting?: boolean;
	theme: Theme;
	/** 같은 예매·같은 묶음에 이미 저장된 환불계좌가 있어, 입력한 계좌가 다른 취소 신청 건에도 적용된다는 안내를 보여줄지 */
	showSharedAccountNotice?: boolean;
}

const normalize = (value: string) => value.trim();

export const RefundAccountModal = ({
	isOpen,
	onClose,
	onSubmit,
	prefillAccount = null,
	isPrefillLoading = false,
	isSubmitting = false,
	theme,
	showSharedAccountNotice = false
}: RefundAccountModalProps) => {
	const [bankName, setBankName] = useState('');
	const [accountNumber, setAccountNumber] = useState('');
	const [accountHolder, setAccountHolder] = useState('');
	// 이번 열림에서 폼을 채울 때 기준으로 삼은 계좌 (제출 시 값이 그대로인지 비교)
	const [baselineAccount, setBaselineAccount] = useState<RefundAccount | null>(null);
	const prefilledRef = useRef(false);
	const { showToast } = useToast();

	// 모달을 열 때 최근 계좌 조회가 끝난 뒤 한 번만 채운다. 이후 refetch로 입력 중인 값을 덮어쓰지 않는다.
	useEffect(() => {
		if (!isOpen) {
			prefilledRef.current = false;
			setBankName('');
			setAccountNumber('');
			setAccountHolder('');
			setBaselineAccount(null);
			return;
		}
		if (isPrefillLoading || prefilledRef.current) return;
		prefilledRef.current = true;
		if (prefillAccount) {
			setBankName(prefillAccount.bankName);
			setAccountNumber(prefillAccount.accountNumber);
			setAccountHolder(prefillAccount.accountHolder);
			setBaselineAccount(prefillAccount);
		}
	}, [isOpen, isPrefillLoading, prefillAccount]);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (isPrefillLoading) return;

		if (!bankName.trim()) {
			showToast({ message: '은행명을 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
			return;
		}
		if (!accountNumber.trim()) {
			showToast({ message: '계좌번호를 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
			return;
		}
		if (!accountHolder.trim()) {
			showToast({ message: '예금주를 입력해주세요.', iconType: 'error', autoCloseTime: 3000 });
			return;
		}

		const trimmed = {
			bankName: bankName.trim(),
			accountNumber: accountNumber.trim(),
			accountHolder: accountHolder.trim(),
		};

		// 미리 채운 계좌와 trim 기준으로 같으면 기존 계좌 id를 재사용한다.
		const unchanged = !!baselineAccount
			&& normalize(trimmed.bankName) === normalize(baselineAccount.bankName)
			&& normalize(trimmed.accountNumber) === normalize(baselineAccount.accountNumber)
			&& normalize(trimmed.accountHolder) === normalize(baselineAccount.accountHolder);

		onSubmit(unchanged && baselineAccount ? { ...trimmed, id: baselineAccount.id } : trimmed);
	};

	const handleClose = () => {
		onClose();
	};

	const labelClass = clsx(
		"block text-sm font-medium mb-2",
		theme === "normal" ? "text-gray-700" :
			theme === "dark" ? "text-gray-200" :
				"text-cyan-100"
	);

	return (
		<Modal isOpen={isOpen} onClose={handleClose}>
			<div className="max-w-md mx-auto">
				<div className="mb-6">
					<h2 className="text-xl font-semibold mb-2">환불계좌 정보 <span className="text-red-500 text-sm">(필수)</span></h2>
					<p className="text-sm opacity-70">티켓 취소 신청 시 환불받을 계좌를 반드시 입력해주세요.</p>
					{showSharedAccountNotice && (
						<p className="text-xs mt-1 opacity-70">{SHARED_REFUND_ACCOUNT_NOTICE}</p>
					)}
					<div className="mt-3 rounded-lg border-2 border-red-500/50 bg-red-500/10 px-3 py-2" role="alert">
						<p className="text-sm font-bold text-red-500 flex items-center gap-1.5"><WarningIcon className="w-4 h-4 shrink-0" />환불계좌를 정확히 입력해야 환불됩니다.</p>
						<p className="text-xs mt-1 text-red-400">은행명·계좌번호·예금주가 일치하지 않으면 환불이 지연되거나 처리되지 않을 수 있습니다.</p>
					</div>
				</div>

				<form onSubmit={handleSubmit} className="space-y-3">
					{isPrefillLoading ? (
						<p className="text-sm opacity-70 py-6 text-center" role="status">환불 계좌를 불러오는 중...</p>
					) : (
						<div className={clsx(
							"p-4 rounded-lg border",
							theme === "normal" ? "bg-gray-50 border-gray-200" :
								theme === "dark" ? "bg-gray-800 border-gray-600" :
									"bg-gray-900/80 border-[var(--neon-cyan)]/50"
						)}>
							<div className="space-y-3">
								<div>
									<label className={labelClass}>은행명</label>
									<Input
										value={bankName}
										onChange={(e) => setBankName(e.target.value)}
										placeholder="예: 신한은행, KB국민은행"
										theme={theme}
									/>
								</div>
								<div>
									<label className={labelClass}>계좌번호</label>
									<Input
										value={accountNumber}
										onChange={(e) => setAccountNumber(e.target.value)}
										placeholder="예: 110-123456789"
										theme={theme}
									/>
								</div>
								<div>
									<label className={labelClass}>예금주</label>
									<Input
										value={accountHolder}
										onChange={(e) => setAccountHolder(e.target.value)}
										placeholder="예: 홍길동"
										theme={theme}
									/>
								</div>
							</div>
						</div>
					)}

					<div className="flex space-x-3 pt-4">
						<Button
							theme={theme === 'normal' ? 'dark' : theme}
							type="button"
							onClick={handleClose}
							padding="py-1"
							className="flex-1 font-semibold"
						>
							취소
						</Button>
						<Button
							theme={theme === 'normal' ? 'dark' : theme}
							type="submit"
							disabled={isSubmitting || isPrefillLoading}
							padding="py-1"
							className="flex-1 font-semibold"
						>
							{isSubmitting ? '처리 중...' : '확인'}
						</Button>
					</div>
				</form>
			</div>
		</Modal>
	);
};

export default RefundAccountModal;
