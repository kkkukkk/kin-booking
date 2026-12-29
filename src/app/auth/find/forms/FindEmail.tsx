'use client'

import ThemeDiv from "@/components/base/ThemeDiv";
import { motion } from "framer-motion";
import { fadeSlideLeft, tabs } from "@/types/ui/motionVariants";
import AnimatedText from "@/components/base/AnimatedText";
import Input from "@/components/base/Input";
import Button from "@/components/base/Button";
import React, { useRef, useState } from "react";
import { useAppSelector } from "@/redux/hooks";
import { RootState } from "@/redux/store";
import {
	findUserEmailByNameAndPhone,
	getAccountRecoveryRateLimitMessage,
	FoundAccountEmail,
	isKakaoOnlyAccount,
	KAKAO_ONLY_ACCOUNT_MESSAGE,
	normalizeRecoveryName,
	normalizeRecoveryPhone,
} from "@/api/accountRecovery";
import { isValidPhoneNumber } from "@/util/validators";
import useAccountRecoveryCooldown from "@/hooks/useAccountRecoveryCooldown";
import { useKakaoLogin } from "@/hooks/api/useAuth";
import { KakaoIcon } from "@/components/icon/KakaoIcon";
import clsx from "clsx";

const MAX_VISIBLE_RESULTS = 3;

const FindEmail = () => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const [name, setName] = useState<string>("");
	const [phoneNumber, setPhoneNumber] = useState<string>("");
	const [checking, setChecking] = useState<boolean>(false);
	const [results, setResults] = useState<FoundAccountEmail[] | null>(null);
	const [rateLimitMessage, setRateLimitMessage] = useState<string | null>(null);
	const [lookupError, setLookupError] = useState<boolean>(false);
	const [inputError, setInputError] = useState<string | null>(null);
	const findLockRef = useRef(false);
	const { cooldownSeconds, isCooldownActive, isCoolingDown, startCooldown } = useAccountRecoveryCooldown();
	const { mutate: kakaoLogin, isPending: kakaoLoginPending } = useKakaoLogin();

	const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const input = e.target.value;
		const filtered = input.replace(/[^0-9-\s]/g, '');
		setPhoneNumber(filtered);
	}

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter" && !e.nativeEvent.isComposing) {
			void handleFindEmail();
		}
	};

	const handleFindEmail = async () => {
		if (findLockRef.current || isCoolingDown()) return;

		if (!normalizeRecoveryName(name)) {
			setInputError("이름을 입력해주세요.");
			return;
		}
		if (!isValidPhoneNumber(phoneNumber)) {
			setInputError("휴대폰 번호를 확인해주세요.");
			return;
		}
		setInputError(null);

		findLockRef.current = true;
		setChecking(true);
		setResults(null);
		setLookupError(false);
		setRateLimitMessage(null);

		try {
			const found = await findUserEmailByNameAndPhone(name, phoneNumber);
			setResults(found);
		} catch (error) {
			const limited = getAccountRecoveryRateLimitMessage(error);
			if (limited) {
				setRateLimitMessage(limited);
				startCooldown(error);
				return;
			}
			console.error("이메일 찾기 실패:", error);
			setLookupError(true);
		} finally {
			findLockRef.current = false;
			setChecking(false);
		}
	}

	const visibleResults = results?.slice(0, MAX_VISIBLE_RESULTS) ?? [];
	const hasKakaoOnly = visibleResults.some(isKakaoOnlyAccount);
	const hasEmailLogin = visibleResults.some((account) => account.hasEmailLogin);
	const labelClass = theme === "normal" ? "text-gray-700" : "text-gray-200";

	return (
		<ThemeDiv
			className={"p-4 rounded-md text-sm md:text-base"}
			isChildren
		>
			<motion.div
				variants={tabs}
				initial="initial"
				animate="animate"
				exit="exit"
			>
				<AnimatedText text={"가입에 사용한 이름과 휴대폰 번호를 입력해주세요."} />
				<motion.div
					variants={fadeSlideLeft}
					initial="hidden"
					animate="visible"
					exit="exit"
					className={"flex flex-col gap-2 mt-4"}
				>
					<div className={"flex flex-col gap-1"}>
						<label htmlFor="find-email-name" className={clsx("text-sm font-medium", labelClass)}>이름</label>
						<Input
							id="find-email-name"
							type={"text"}
							name={"name"}
							autoComplete="name"
							placeholder={"이름을 입력해주세요."}
							theme={theme}
							onChange={(e) => setName(e.target.value)}
							className={"font text-base min-h-[44px]"}
							value={name}
							onKeyDown={handleKeyDown}
							disabled={checking}
						/>
					</div>
					<div className={"flex flex-col gap-1"}>
						<label htmlFor="find-email-phone" className={clsx("text-sm font-medium", labelClass)}>휴대폰 번호</label>
						<Input
							id="find-email-phone"
							type={"tel"}
							inputMode="numeric"
							autoComplete="tel-national"
							name={"phoneNumber"}
							placeholder={"01012345678"}
							theme={theme}
							onChange={handlePhoneChange}
							className={"font text-base min-h-[44px]"}
							value={phoneNumber}
							onKeyDown={handleKeyDown}
							maxLength={13}
							disabled={checking}
						/>
					</div>
					{inputError && <p role="alert" className="text-sm text-red-400">{inputError}</p>}
					<Button
						theme={"dark"}
						width={"w-full"}
						fontSize={"text-sm md:text-base font-semibold"}
						padding={"px-2 py-1.5"}
						onClick={() => { void handleFindEmail(); }}
						disabled={checking || isCooldownActive}
					>
						{
							checking ? (
								<div className="animate-spin w-5 h-5 border-t-2 border-white rounded-full mx-auto" />
							) : (
								"이메일 찾기"
							)
						}
					</Button>
				</motion.div>
				<div
					aria-live="polite"
					className={"mt-4 text-sm md:text-base min-h-[20px] transition-all duration-300 ease-in-out break-words whitespace-normal break-normal"}
				>
					{results && results.length > 0 && (
						<div className="flex flex-col gap-3">
							<p>입력한 정보로 가입된 이메일을 찾았어요!</p>
							<ul className="flex flex-col gap-2">
								{visibleResults.map((account, index) => (
									<li key={`${account.maskedEmail}-${index}`} className="flex flex-col gap-1">
										<span>
											이메일: <span className={"font-semibold break-all"}>{account.maskedEmail}</span>
										</span>
										{isKakaoOnlyAccount(account) ? (
											<span className={clsx("text-sm", labelClass)}>{KAKAO_ONLY_ACCOUNT_MESSAGE}</span>
										) : !account.hasEmailLogin ? (
											<span className={clsx("text-sm", labelClass)}>소셜 로그인으로 가입한 계정이에요. 가입한 소셜 로그인을 이용해 주세요.</span>
										) : account.providers.includes("kakao") ? (
											<span className={clsx("text-sm", labelClass)}>이메일 로그인과 카카오 로그인을 모두 사용할 수 있어요.</span>
										) : null}
									</li>
								))}
							</ul>
							{results.length > MAX_VISIBLE_RESULTS && (
								<p className="text-sm">더 많은 계정이 있으면 관리자에게 문의해 주세요.</p>
							)}
							{hasEmailLogin && (
								<p className="text-sm">비밀번호가 기억나지 않으면 위의 비밀번호 찾기를 이용해 주세요.</p>
							)}
							{hasKakaoOnly && (
								<button
									type="button"
									onClick={() => kakaoLogin()}
									disabled={kakaoLoginPending}
									className={clsx(
										'w-full min-h-[44px] rounded-md py-2.5 text-base font-semibold transition-opacity',
										'flex items-center justify-center gap-2',
										'bg-[#FEE500] text-[#191919] hover:opacity-90',
										kakaoLoginPending && 'opacity-60 cursor-not-allowed',
									)}
								>
									<KakaoIcon className="w-5 h-5 shrink-0" />
									카카오로 로그인하기
								</button>
							)}
						</div>
					)}
					{results && results.length === 0 && (
						<span>입력한 이름과 휴대폰 번호로 가입된 계정이 없어요.</span>
					)}
					{rateLimitMessage && <span role="alert" className="text-red-400">{rateLimitMessage}</span>}
					{isCooldownActive && (
					<span className="mt-1 block text-sm text-red-400">{cooldownSeconds}초 후 다시 시도해 주세요</span>
					)}
					{lookupError && (
						<span role="alert" className="text-red-400">이메일을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.</span>
					)}
				</div>
			</motion.div>
		</ThemeDiv>
	);
};

export default FindEmail;
