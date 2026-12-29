'use client'

import { motion } from "framer-motion";
import { textContainer, textContainerItem } from "@/types/ui/motionVariants";
import { EventWithCurrentStatus } from "@/types/dto/events";
import { PaymentAccount } from "@/types/model/paymentAccount";
import ThemeDiv from "@/components/base/ThemeDiv";
import Button from "@/components/base/Button";
import CheckCircleIcon from "@/components/icon/CheckCircleIcon";
import { useAppSelector } from "@/redux/hooks";
import { RootState } from "@/redux/store";
import useToast from "@/hooks/useToast";
import { useEventById } from "@/hooks/api/useEvents";
import { EventStatus } from "@/types/model/events";
import clsx from "clsx";
import CopyIconButton from "@/components/base/CopyIconButton";
import { useEffect, useRef, useState } from "react";
import { formatKst } from '@/util/kstDateTime';

interface PaymentStepProps {
	event: EventWithCurrentStatus;
	quantity: number;
	ticketHolder: string;
	paymentAccounts: PaymentAccount[];
	onGoToMyPage: () => void;
	eventId: string; // eventId 추가
}

const PaymentStep = ({
	event,
	quantity,
	ticketHolder,
	paymentAccounts,
	onGoToMyPage,
	eventId
}: PaymentStepProps) => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const { showToast } = useToast();

	// 공연 상태 확인 관련 상태
	const [isCheckingStatus, setIsCheckingStatus] = useState(true);
	const [hasCheckedStatus, setHasCheckedStatus] = useState(false);
	const [hasCheckError, setHasCheckError] = useState(false);
	const [checkedEventStatus, setCheckedEventStatus] = useState<EventStatus | undefined>(undefined);
	const mountedRef = useRef(false);
	const autoCheckStartedRef = useRef(false);
	const checkingRef = useRef(false);

	// 실시간 공연 상태 조회
	const { refetch: refetchEvent } = useEventById(eventId);

	const totalAmount = event.ticketPrice * quantity;

	// 공연 상태 확인 결과만 사용한다. ongoing일 때만 입금 계좌를 보여 준다.
	const isEventSoldOut = checkedEventStatus === EventStatus.SoldOut;
	const isEventOngoing = checkedEventStatus === EventStatus.Ongoing;
	const unavailableMessage = isEventSoldOut
		? '공연이 매진되었습니다. 자세한 내용은 관리자에게 문의해 주세요.'
		: '현재 입금할 수 없는 공연 상태입니다. 자세한 내용은 관리자에게 문의해 주세요.';

	// 공연 상태 확인
	const checkEventStatus = async () => {
		if (checkingRef.current) return;
		checkingRef.current = true;
		setIsCheckingStatus(true);
		try {
			// React Query는 네트워크 오류를 예외 대신 결과 객체로 반환한다.
			const result = await refetchEvent();
			if (!mountedRef.current) return;
			if (result.isError) {
				setHasCheckError(true);
				showToast({
					message: '공연 상태 확인 중 오류가 발생했습니다',
					iconType: 'error',
					autoCloseTime: 3000
				});
			} else {
				setCheckedEventStatus(result.data?.status);
				setHasCheckError(false);
				setHasCheckedStatus(true);
			}
		} catch {
			if (!mountedRef.current) return;
			setHasCheckError(true);
			showToast({
				message: '공연 상태 확인 중 오류가 발생했습니다',
				iconType: 'error',
				autoCloseTime: 3000
			});
		} finally {
			checkingRef.current = false;
			if (mountedRef.current) setIsCheckingStatus(false);
		}
	};

	const checkEventStatusRef = useRef(checkEventStatus);
	useEffect(() => {
		checkEventStatusRef.current = checkEventStatus;
	});

	useEffect(() => {
		mountedRef.current = true;
		if (!autoCheckStartedRef.current) {
			autoCheckStartedRef.current = true;
			void checkEventStatusRef.current();
		}
		return () => {
			mountedRef.current = false;
		};
	}, []);

	// 마이페이지로 이동 시 localStorage 정리
	const handleGoToMyPage = () => {
		// 예매 완료 상태 제거
		localStorage.removeItem(`reservation_${eventId}`);
		// 마이페이지로 이동
		onGoToMyPage();
	};

	return (
		<div className="relative space-y-4">
			{/* 성공 메시지 */}
			<motion.div
				variants={textContainer}
				initial="hidden"
				animate="visible"
				className={clsx(
					"flex flex-col items-center text-center p-6 rounded-xl border-2 mt-4",
					theme === "normal"
						? "bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200 shadow-sm"
						: theme === "dark"
							? "bg-gradient-to-br from-blue-950/30 to-indigo-950/30 border-blue-600/50 shadow-lg"
							: "bg-gradient-to-br from-blue-950/20 to-indigo-950/20 border-blue-500/50 shadow-lg"
				)}
			>
				<motion.div
					variants={textContainerItem}
					className={clsx(
						"w-12 h-12 rounded-full flex items-center justify-center",
						theme === "normal"
							? "bg-gradient-to-br from-blue-500 to-indigo-500"
							: "bg-gradient-to-br from-blue-500 to-indigo-500"
					)}
				>
					<CheckCircleIcon className="w-8 h-8 text-white" />
				</motion.div>

				<motion.h2
					variants={textContainerItem}
					className={clsx(
						"text-xl md:text-2xl font-bold mt-2.5 mb-2",
						theme === "normal" ? "text-blue-800" : "text-blue-100"
					)}
				>
					예매 신청이 접수됐어요
				</motion.h2>

				<motion.p
					variants={textContainerItem}
					className={clsx(
						"text-sm md:text-base",
						theme === "normal" ? "text-blue-600" : "text-blue-200"
					)}
				>
					아래 정보 확인 후 이체해주세요!
				</motion.p>
			</motion.div>

			{/* 입금 전 공연 상태 확인 */}
			<ThemeDiv isChildren className="rounded-lg p-4">
				<div className="flex items-center justify-between mb-3">
					<h3 className="text-base font-semibold">
						입금 전 공연 상태 확인
					</h3>
					<Button
						onClick={checkEventStatus}
						theme={theme === "normal" ? "dark" : theme}
						padding="px-3 py-2"
						fontSize="text-xs md:text-sm"
						reverse={theme === "normal"}
						disabled={isCheckingStatus}
						className="font-semibold"
					>
						{isCheckingStatus ? '확인 중...' : '다시 확인'}
					</Button>
				</div>

				{/* 상태 확인 결과 메시지 */}
				{hasCheckedStatus && !hasCheckError && !isCheckingStatus && (
					<div className={clsx(
						"p-3 rounded-lg text-sm font-medium",
						!isEventOngoing
							? theme === "normal"
								? "bg-red-50 border border-red-200 text-red-700"
								: theme === "dark"
									? "bg-red-950/30 border border-red-600/50 text-red-300"
									: "bg-red-950/20 border border-red-500/50 text-red-300"
							: theme === "normal"
								? "bg-green-50 border border-green-200 text-green-700"
								: theme === "dark"
									? "bg-green-950/30 border border-green-600/50 text-green-300"
									: "bg-green-950/20 border border-green-500/50 text-green-300"
					)}>
						{isEventOngoing
							? '공연이 매진되지 않았어요! 입금을 진행해주세요!'
							: unavailableMessage
						}
					</div>
				)}

				{/* 확인 중 및 오류 안내 */}
				{isCheckingStatus ? (
					<div className="p-3 text-sm opacity-70" role="status">
						공연 상태를 확인하고 있습니다...
					</div>
				) : hasCheckError ? (
					<div className={clsx(
						"p-3 rounded-lg text-sm font-medium",
						theme === "normal" ? "bg-red-50 border border-red-200 text-red-700"
							: theme === "dark" ? "bg-red-950/30 border border-red-600/50 text-red-300"
								: "bg-red-950/20 border border-red-500/50 text-red-300"
					)}>
						공연 상태 확인 중 오류가 발생했습니다
					</div>
				) : !hasCheckedStatus && (
					<div className={clsx(
						"p-3 rounded-lg text-sm",
						theme === "normal"
							? "bg-amber-50 border border-amber-200 text-amber-700"
							: theme === "dark"
								? "bg-amber-950/30 border border-amber-600/50 text-amber-300"
								: "bg-amber-950/20 border border-amber-500/50 text-amber-300"
					)}>
						입금 전에 공연 상태를 다시 한번 확인해주세요
					</div>
				)}
			</ThemeDiv>

			<div className="space-y-4">
				{/* 예매 정보 요약 */}
				<ThemeDiv isChildren className="rounded-lg p-4">
					<motion.h3
						variants={textContainerItem}
						className="text-lg font-medium mb-3"
					>
						예매 정보
					</motion.h3>
					<div className="space-y-2 text-sm">
						<div className="flex justify-between">
							<span className="opacity-70">공연명</span>
							<span className="font-medium">{event.eventName}</span>
						</div>
						<div className="flex justify-between">
							<span className="opacity-70">날짜</span>
							<span className="font-medium">
								{formatKst(event.eventDate, 'YYYY년 MM월 DD일 (ddd) HH:mm')}
							</span>
						</div>
						<div className="flex justify-between">
							<span className="opacity-70">예매자</span>
							<span className="font-medium">{ticketHolder}</span>
						</div>
						<div className="flex justify-between">
							<span className="opacity-70">수량</span>
							<span className="font-medium">{quantity}매</span>
						</div>
						<div className={clsx(
							"flex justify-between items-center gap-2 border-t pt-2 mt-1",
							theme === "normal" ? "border-gray-200" : "border-gray-600"
						)}>
							<span className="font-semibold">총 금액</span>
							<div className="flex items-center gap-2">
								<span className={clsx(
									"font-bold text-lg md:text-xl",
									theme === "normal" ? "text-blue-700" : theme === "neon" ? "text-cyan-300" : "text-blue-300"
								)}>
									{totalAmount.toLocaleString()}원
								</span>
								<CopyIconButton
									iconOnly
									text={String(totalAmount)}
									successMessage="입금 금액을 복사했어요"
									ariaLabel="입금 금액 복사"
									theme={theme}
								/>
							</div>
						</div>
					</div>
				</ThemeDiv>

				{isCheckingStatus ? (
					<ThemeDiv isChildren className="rounded-lg p-4">
						<div role="status" className="flex items-center justify-center gap-2 py-6 text-sm">
							<span aria-hidden="true" className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
							<span>공연 상태를 확인한 뒤 입금 계좌 정보를 표시합니다</span>
						</div>
					</ThemeDiv>
				) : hasCheckError ? (
					<ThemeDiv isChildren className="rounded-lg p-4">
						<div role="alert" className="space-y-3 text-sm">
							<p className={theme === "normal" ? "text-red-700" : "text-red-300"}>
								공연 상태 확인 중 오류가 발생했습니다
							</p>
							<Button
								onClick={checkEventStatus}
								theme={theme === "normal" ? "dark" : theme}
								padding="px-3 py-2"
								fontSize="text-xs md:text-sm"
								reverse={theme === "normal"}
								disabled={isCheckingStatus}
								className="font-semibold"
							>
								다시 확인
							</Button>
						</div>
					</ThemeDiv>
				) : hasCheckedStatus && !isEventOngoing ? (
					<ThemeDiv isChildren className="rounded-lg p-4">
						<div className="space-y-3 text-sm">
							<p className={clsx("font-medium", theme === "normal" ? "text-red-700" : "text-red-300")}>
								{unavailableMessage}
							</p>
						</div>
					</ThemeDiv>
				) : hasCheckedStatus && isEventOngoing ? (
					<ThemeDiv isChildren className="rounded-lg p-4">
						<h3 className="text-base font-semibold mb-3">
							입금 계좌 정보
						</h3>
						{paymentAccounts.map((account, index) => (
							<div key={account.id} className="space-y-3">
								{index > 0 && (
									<div className="border-t border-gray-200 pt-3 mt-3">
										<p className="text-xs opacity-50 text-center">또는</p>
									</div>
								)}
								<div className="space-y-2">
									<div className="flex justify-between items-center">
										<span className="opacity-70 text-sm">은행</span>
										<span className="font-medium text-sm">{account.bankName}</span>
									</div>
									<div className="flex justify-between items-center gap-2">
										<span className="opacity-70 text-sm">계좌번호</span>
										<div className="flex items-center gap-2">
											<span className="font-medium font-mono text-sm break-all">{account.accountNumber}</span>
											<CopyIconButton
												iconOnly
												text={account.accountNumber}
												successMessage="계좌번호를 복사했어요"
												ariaLabel="계좌번호 복사"
												theme={theme}
											/>
										</div>
									</div>
									<div className="flex justify-between items-center">
										<span className="opacity-70 text-sm">예금주</span>
										<span className="font-medium text-sm">{account.accountHolder}</span>
									</div>
									{account.description && (
										<div className={`mt-3 p-3 rounded-lg ${theme === 'normal'
											? 'bg-amber-50 border border-amber-200'
											: theme === 'neon'
												? 'bg-amber-950/20 border border-amber-400/50'
												: 'bg-amber-950/30 border border-amber-800/50'
											}`}>
											<p className={`text-xs ${theme === 'normal'
												? 'text-amber-800'
												: theme === 'neon'
													? 'text-amber-200'
													: 'text-amber-200'
												}`}>
												{account.description}
											</p>
										</div>
									)}
								</div>
							</div>
						))}
					</ThemeDiv>
				) : null}

				</div>

			{/* 주의사항 */}
			<ThemeDiv isChildren className="rounded-lg p-4">
				<h3 className="text-base font-semibold mb-3">
					입금 시 주의사항
				</h3>
				<div className="space-y-2 text-sm">
					<div className="flex items-start space-x-2">
						<span className="text-red-500 font-bold text-xs">•</span>
						<span>입금자명을 <strong>{ticketHolder}</strong>으로 해주세요</span>
					</div>
					<div className="flex items-start space-x-2">
						<span className="text-red-500 font-bold text-xs">•</span>
						<span>관리자가 입금을 확인한 뒤 예매를 승인합니다</span>
					</div>
					<div className="flex items-start space-x-2">
						<span className="text-red-500 font-bold text-xs">•</span>
						<span>입금 확인 전까지는 예매가 확정되지 않습니다</span>
					</div>
					<div className="flex items-start space-x-2">
						<span className="text-red-500 font-bold text-xs">•</span>
						<span>안내 계좌 외 어떤 계좌로도 입금 요청을 드리지 않습니다</span>
					</div>
					<div className="flex items-start space-x-2">
						<span className="text-blue-500 font-bold text-xs">•</span>
						<span>입금 계좌 정보는 마이페이지에서 다시 확인할 수 있습니다</span>
					</div>
				</div>
			</ThemeDiv>

			{/* 마이페이지로 이동 버튼 */}
			<motion.div
				initial={{ opacity: 0, y: 20 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.5, duration: 0.6 }}
				className="mt-6"
			>
				<Button
					theme="dark"
					width="w-full"
					fontSize="text-base"
					padding="px-2 py-1.5 md:py-2"
					onClick={handleGoToMyPage}
					reverse={theme === "normal"}
					className="font-semibold"
				>
					마이페이지로 이동
				</Button>
			</motion.div>
		</div>
	);
};

export default PaymentStep;
