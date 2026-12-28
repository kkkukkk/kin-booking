'use client';

import { useRef, useState } from 'react';
import clsx from 'clsx';
import Modal from '@/components/Modal';
import Button from '@/components/base/Button';
import Input from '@/components/base/Input';
import useToast from '@/hooks/useToast';
import { useAnonymizeWithdrawnUser } from '@/hooks/api/useUsers';
import { UserWithRoles } from '@/types/dto/user';
import { UserManagementInfo } from '@/types/model/userManagement';
import { formatKst, kstCalendarDayDiff } from '@/util/kstDateTime';
import { Theme } from '@/types/ui/theme';
import { getPermissionErrorMessage } from '@/util/permissionError';

interface UserAnonymizeModalProps {
	user: UserWithRoles;
	managementInfo: UserManagementInfo | null;
	theme: Theme;
	onClose: () => void;
	/** 파기 성공(또는 이미 파기됨) 후 호출 */
	onAnonymized: () => void;
}

const CONFIRM_TEXT = '파기';

const PURGED_ITEMS = [
	'이름, 이메일, 전화번호',
	'로그인 연동 정보(소셜 계정 매핑)',
	'환불 계좌 정보',
	'예매자명, 결제 계좌정보·메모, 팀 멤버 프로필, 양도 사유',
	'이 회원의 인증 오류 로그',
];

const UserAnonymizeModal = ({ user, managementInfo, theme, onClose, onAnonymized }: UserAnonymizeModalProps) => {
	const { showToast } = useToast();
	const anonymizeMutation = useAnonymizeWithdrawnUser();
	const [confirmInput, setConfirmInput] = useState('');
	const [blockMessage, setBlockMessage] = useState<string | null>(null);
	// 실행 중 중복 클릭·닫기를 막는 잠금
	const anonymizeLockRef = useRef(false);
	const [isAnonymizing, setIsAnonymizing] = useState(false);

	const deletedAt = managementInfo?.deletedAt ?? user.deletedAt ?? null;
	const elapsedDays = deletedAt ? kstCalendarDayDiff(deletedAt, new Date().toISOString()) : null;
	const unusedTicketCount = managementInfo?.unusedTicketCount ?? 0;
	const pendingRefundCount = managementInfo?.pendingRefundCount ?? 0;
	const pendingReservationCount = managementInfo?.pendingReservationCount ?? 0;
	const blockedByPendingRefund = pendingRefundCount > 0 || blockMessage !== null;
	const confirmed = confirmInput.trim() === CONFIRM_TEXT;

	const labelClass = theme === 'normal' ? 'text-gray-600' : 'text-gray-300';
	const warningClass =
		theme === 'normal'
			? 'bg-orange-50 border border-orange-200 text-orange-800'
			: theme === 'neon'
				? 'bg-orange-950/20 border border-orange-600/50 text-orange-200'
				: 'bg-orange-900/20 border border-orange-700/50 text-orange-200';
	const dangerButtonClass =
		theme === 'normal'
			? 'bg-red-600 text-white hover:bg-red-700'
			: theme === 'neon'
				? 'bg-red-600 text-white border border-red-400 shadow-[0_0_10px_rgba(248,113,113,0.6)]'
				: 'bg-red-700 text-white hover:bg-red-600';

	const handleClose = () => {
		if (anonymizeLockRef.current || isAnonymizing) return;
		onClose();
	};

	const handleAnonymize = async () => {
		if (anonymizeLockRef.current) return;
		if (!confirmed || blockedByPendingRefund) return;
		anonymizeLockRef.current = true;
		setIsAnonymizing(true);
		try {
			const result = await anonymizeMutation.mutateAsync(user.id);
			if (result.success) {
				showToast({
					message: result.code === 'ALREADY_ANONYMIZED' ? '이미 개인정보가 파기된 회원이에요.' : '개인정보를 파기했어요.',
					iconType: 'success',
					autoCloseTime: 3000,
				});
				onAnonymized();
				return;
			}

			switch (result.code) {
				case 'HAS_PENDING_REFUNDS':
					setBlockMessage('미완료 환불 요청이 있어 개인정보를 파기할 수 없어요. 환불 처리를 먼저 끝내 주세요.');
					showToast({ message: '미완료 환불 요청이 있어 파기할 수 없어요.', iconType: 'error', autoCloseTime: 4000 });
					break;
				case 'SHARED_REFUND_ACCOUNT':
					setBlockMessage('다른 회원과 함께 쓰는 환불 계좌가 있어 개인정보를 파기할 수 없어요.');
					showToast({ message: '공유된 환불 계좌가 있어 파기할 수 없어요.', iconType: 'error', autoCloseTime: 4000 });
					break;
				case 'NOT_DELETED':
					showToast({ message: '탈퇴한 회원만 개인정보를 파기할 수 있어요.', iconType: 'error', autoCloseTime: 4000 });
					break;
				case 'NOT_FOUND':
					showToast({ message: '회원을 찾을 수 없어요.', iconType: 'error', autoCloseTime: 4000 });
					break;
				default:
					showToast({ message: '개인정보를 파기하지 못했어요. 잠시 후 다시 시도해 주세요.', iconType: 'error', autoCloseTime: 4000 });
			}
		} catch (error) {
			console.error('개인정보 파기 실패:', error);
			showToast({
				message: getPermissionErrorMessage(error) ?? '개인정보를 파기하지 못했어요. 잠시 후 다시 시도해 주세요.',
				iconType: 'error',
				autoCloseTime: 4000,
			});
		} finally {
			anonymizeLockRef.current = false;
			setIsAnonymizing(false);
		}
	};

	return (
		<Modal onClose={handleClose}>
			<div className="w-[calc(100vw-4rem)] max-w-md">
				<h2 className="text-lg font-bold mb-4">개인정보 파기</h2>

				<div className="space-y-2 mb-4">
					<div className="flex items-center justify-between gap-3">
						<span className={clsx('text-sm', labelClass)}>이름</span>
						<span className="text-sm break-all text-right">{user.name}</span>
					</div>
					<div className="flex items-center justify-between gap-3">
						<span className={clsx('text-sm', labelClass)}>이메일</span>
						<span className="text-sm break-all text-right">{user.email}</span>
					</div>
					<div className="flex items-center justify-between gap-3">
						<span className={clsx('text-sm', labelClass)}>회원 상태</span>
						<span className="text-sm">탈퇴</span>
					</div>
					<div className="flex items-center justify-between gap-3">
						<span className={clsx('text-sm', labelClass)}>탈퇴 후 경과</span>
						<span className="text-sm text-right">
							{deletedAt
								? `탈퇴 후 ${elapsedDays ?? 0}일 경과 (탈퇴일 ${formatKst(deletedAt, 'YYYY-MM-DD')})`
								: '탈퇴일을 확인할 수 없어요'}
						</span>
					</div>
				</div>

				{unusedTicketCount > 0 && (
					<div className={clsx('rounded p-3 text-sm mb-3', warningClass)}>
						미사용 티켓 {unusedTicketCount}매가 있어요. 환불·취소 처리 여부를 먼저 확인해 주세요. 그래도 파기는 진행할 수 있어요.
					</div>
				)}
				{pendingReservationCount > 0 && (
					<div className={clsx('rounded p-3 text-sm mb-3', warningClass)}>
						대기 중인 예매 {pendingReservationCount}건이 있어요. 처리 여부를 먼저 확인해 주세요.
					</div>
				)}
				{pendingRefundCount > 0 && (
					<div className="rounded p-3 text-sm mb-3 bg-red-900/20 border border-red-600/50 text-red-400">
						미완료 환불 요청 {pendingRefundCount}건이 있어 개인정보를 파기할 수 없어요. 환불 처리를 먼저 끝내 주세요.
					</div>
				)}
				{blockMessage && pendingRefundCount === 0 && (
					<div className="rounded p-3 text-sm mb-3 bg-red-900/20 border border-red-600/50 text-red-400">{blockMessage}</div>
				)}

				<div className="mb-4">
					<p className="text-sm font-medium mb-2">파기되는 항목</p>
					<ul className={clsx('list-disc pl-5 space-y-1 text-sm', labelClass)}>
						{PURGED_ITEMS.map((item) => (
							<li key={item}>{item}</li>
						))}
					</ul>
					<p className={clsx('text-xs mt-2', labelClass)}>
						예매·티켓·결제 기록은 식별자와 상태·금액만 남기고 유지돼요. 파기한 개인정보는 되돌릴 수 없어요.
					</p>
				</div>

				<div className="mb-4">
					<label htmlFor="anonymize-confirm" className="block text-sm font-medium mb-2">
						계속하려면 <span className="font-bold">{CONFIRM_TEXT}</span>를 입력해 주세요.
					</label>
					<Input
						id="anonymize-confirm"
						theme={theme}
						value={confirmInput}
						onChange={(e) => setConfirmInput(e.target.value)}
						placeholder={CONFIRM_TEXT}
						disabled={isAnonymizing || blockedByPendingRefund}
						autoComplete="off"
						className="min-h-[44px]"
					/>
					{unusedTicketCount > 0 && (
						<p className={clsx('text-xs mt-2', labelClass)}>미사용 티켓 {unusedTicketCount}매가 남아 있어요.</p>
					)}
				</div>

				<div className="flex justify-end gap-2">
					<Button
						theme="dark"
						reverse={theme === 'normal'}
						onClick={handleClose}
						disabled={isAnonymizing}
						fontSize="text-sm"
						padding="px-4 py-2"
						className="font-semibold min-h-[44px]"
					>
						취소
					</Button>
					<button
						type="button"
						onClick={() => { void handleAnonymize(); }}
						disabled={!confirmed || isAnonymizing || blockedByPendingRefund}
						className={clsx(
							'px-4 py-2 rounded text-sm font-semibold min-h-[44px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
							dangerButtonClass,
						)}
					>
						{isAnonymizing ? '파기 중...' : '파기하기'}
					</button>
				</div>
			</div>
		</Modal>
	);
};

export default UserAnonymizeModal;
