'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import { AnimatePresence, motion } from 'framer-motion';
import { bottomUp, bottomUpDelay } from '@/types/ui/motionVariants';
import { OnboardingStep } from '@/types/ui/onboardingStep';
import { useAlert } from '@/providers/AlertProvider';
import { useCompleteOnboarding } from '@/hooks/api/useOnboarding';
import { getSignupMethodFromSession, setAuthCredentialsForOnboarding } from '@/api/onboarding';
import { useSpinner } from '@/hooks/useSpinner';
import { useRouter } from 'next/navigation';
import { useSession } from '@/hooks/useSession';
import Name from '@/app/register/components/Name';
import Email from '@/app/register/components/Email';
import Password from '@/app/register/components/Password';
import PhoneNumber from '@/app/register/components/PhoneNumber';
import Consent from '@/app/register/components/Consent';
import Button from '@/components/base/Button';
import ProgressBar from '@/components/base/ProgressBar';
import { SIGNUP_CHECK_PATH } from '@/constants/onboarding';
import clsx from 'clsx';
import useToast from '@/hooks/useToast';
import { resolveRedirectAfterLogin } from '@/util/postLoginRedirect';

const getInitialName = (session: NonNullable<ReturnType<typeof useSession>['session']>) =>
	(session.user.user_metadata?.display_name as string | undefined) ??
	(session.user.user_metadata?.full_name as string | undefined) ??
	'';

const SignupOnboardingClient = () => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const router = useRouter();
	const { session, loading: sessionLoading } = useSession();
	const { mutateAsync: completeOnboardingAsync, isPending } = useCompleteOnboarding();
	const { showToast, hideToast } = useToast();
	const { showAlert } = useAlert();
	const { showSpinner, hideSpinner } = useSpinner();

	const needsEmailStep = !session?.user.email;

	const steps = useMemo<OnboardingStep[]>(() => {
		if (needsEmailStep) {
			return ['consent', 'name', 'email', 'password', 'phoneNumber'];
		}
		return ['consent', 'name', 'password', 'phoneNumber'];
	}, [needsEmailStep]);

	const [step, setStep] = useState<OnboardingStep>('consent');

	const [personalChecked, setPersonalChecked] = useState(false);
	const [termsChecked, setTermsChecked] = useState(false);
	const [marketingChecked, setMarketingConsent] = useState(false);

	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [passwordValidationReason, setPasswordValidationReason] = useState('');
	const [phoneNumber, setPhoneNumber] = useState('');

	const [isValidName, setIsValidName] = useState(false);
	const [isValidEmail, setIsValidEmail] = useState(false);
	const [isValidPassword, setIsValidPassword] = useState(false);
	const [isValidPhone, setIsValidPhone] = useState(false);

	const [isDuplicateEmail, setIsDuplicateEmail] = useState<boolean | null>(null);
	const [isDuplicatePhone, setIsDuplicatePhone] = useState<boolean | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const submittingRef = useRef(false);
	const appliedCredentialsRef = useRef<{ email: string; password: string; needsEmailUpdate: boolean } | null>(null);

	const toastConfigs = {
		consent: {
			message: '필수 항목에 동의해주세요!',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		name: {
			message: '이름을 2자 이상 입력해주세요!',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		emailInvalid: {
			message: '유효한 이메일을 입력해주세요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		emailDuplicate: {
			message: '이메일 중복검사를 해주세요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		passwordInvalidFormat: {
			message: '비밀번호는 특수문자 포함 8자 이상 입력해주세요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		passwordNotMatch: {
			message: '비밀번호가 서로 일치하지 않아요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		phone: {
			message: '유효한 휴대폰 번호를 입력해주세요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		phoneDuplicate: {
			message: '휴대폰 번호 중복검사를 해주세요.',
			iconType: 'warning' as const,
			autoCloseTime: 3000,
		},
		submitInvalid: {
			message: '입력한 정보에 오류가 있어요. 다시 확인해주세요.',
			iconType: 'error' as const,
			autoCloseTime: 3000,
		},
	} as const;

	type ToastKey = keyof typeof toastConfigs;

	const showToastAlert = (key: ToastKey) => {
		const { message, iconType, autoCloseTime } = toastConfigs[key];
		showToast({ message, iconType, autoCloseTime });
	};

	useEffect(() => {
		if (!session) return;

		const initialName = getInitialName(session);
		if (initialName) {
			setName(initialName);
		}
		if (session.user.email) {
			setEmail(session.user.email);
		}
	}, [session]);

	useEffect(() => {
		if (!steps.includes(step)) {
			setStep(steps[0]);
		}
	}, [steps, step]);

	const handleComplete = async () => {
		if (!session || submittingRef.current) return;

		const resolvedEmail = session.user.email ?? email;
		if (!isValidName || !isValidPassword || !isValidPhone || !resolvedEmail) {
			showToastAlert('submitInvalid');
			return;
		}

		if (needsEmailStep && (!isValidEmail || isDuplicateEmail === null || isDuplicateEmail)) {
			showToastAlert('submitInvalid');
			return;
		}

		submittingRef.current = true;
		setIsSubmitting(true);

		try {
			const applied = appliedCredentialsRef.current;
			const credentialsAlreadyApplied =
				applied !== null
				&& applied.password === password
				&& applied.needsEmailUpdate === needsEmailStep
				&& (!needsEmailStep || applied.email === resolvedEmail);

			if (!credentialsAlreadyApplied) {
				try {
					await setAuthCredentialsForOnboarding({
						email: resolvedEmail,
						password,
						needsEmailUpdate: needsEmailStep,
					});
				} catch (credError) {
					const credMessage = credError instanceof Error ? credError.message : '';
					if (!credMessage.includes('New password should be different from the old password')) {
						throw credError;
					}
				}
				appliedCredentialsRef.current = {
					email: resolvedEmail,
					password,
					needsEmailUpdate: needsEmailStep,
				};
			}

			await completeOnboardingAsync({
				name,
				email: resolvedEmail,
				phoneNumber,
				marketingConsent: marketingChecked,
				signupMethod: getSignupMethodFromSession(session),
			});

			showToast({
				message: '회원가입이 완료됐어요. 서비스를 이용해 주세요.',
				iconType: 'success',
				autoCloseTime: 3000,
			});
			router.replace(resolveRedirectAfterLogin('/'));
		} catch (error) {
			const message = error instanceof Error ? error.message : '';

			if (message.includes('Password should be at least')) {
				showToast({
					message: '비밀번호는 특수문자 포함 8자 이상 입력해주세요.',
					iconType: 'warning',
					autoCloseTime: 3000,
				});
				return;
			}

			if (message.includes('Email already registered')) {
				showToast({
					message: '이미 가입된 이메일이에요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				return;
			}

			if (message.includes('Phone number already registered')) {
				showToast({
					message: '이미 가입된 휴대폰 번호예요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				return;
			}

			showToast({
				message: '가입 처리 중 오류가 발생했어요.',
				iconType: 'error',
				autoCloseTime: 3000,
			});
		} finally {
			submittingRef.current = false;
			setIsSubmitting(false);
		}
	};

	const getStepStatus = (): { canProceed: boolean; toastKey: ToastKey | null } => {
		switch (step) {
			case 'consent': {
				const canProceed = personalChecked && termsChecked;
				return { canProceed, toastKey: 'consent' };
			}
			case 'name': {
				const canProceed = isValidName;
				return { canProceed, toastKey: 'name' };
			}
			case 'email':
				if (!isValidEmail) {
					return { canProceed: false, toastKey: 'emailInvalid' };
				}
				if (isDuplicateEmail === null || isDuplicateEmail === true) {
					return { canProceed: false, toastKey: 'emailDuplicate' };
				}
				return { canProceed: true, toastKey: null };
			case 'password': {
				if (isValidPassword) return { canProceed: true, toastKey: null };
				return {
					canProceed: false,
					toastKey:
						passwordValidationReason === 'invalidFormat'
							? 'passwordInvalidFormat'
							: 'passwordNotMatch',
				};
			}
			case 'phoneNumber':
				if (!isValidPhone) return { canProceed: false, toastKey: 'phone' };
				if (isDuplicatePhone === null || isDuplicatePhone === true) {
					return { canProceed: false, toastKey: 'phoneDuplicate' };
				}
				return { canProceed: true, toastKey: null };
		}
	};

	const onNext = async () => {
		if (submittingRef.current) return;
		hideToast();
		const { canProceed, toastKey } = getStepStatus();
		if (!canProceed) {
			if (toastKey) showToastAlert(toastKey);
			return;
		}

		if (step === 'phoneNumber') {
			const resolvedEmail = session?.user.email ?? email;
			const confirmed = await showAlert({
				type: 'confirm',
				title: '확인',
				message: `이름: ${name}\n이메일: ${resolvedEmail}\n휴대폰번호: ${phoneNumber.replace(/[^0-9]/g, '')}\n\n해당 정보로 가입할까요?`,
			});
			if (confirmed) {
				await handleComplete();
			}
			return;
		}

		const currentIndex = steps.indexOf(step);
		const nextStep = steps[currentIndex + 1];
		if (nextStep) setStep(nextStep);
	};

	const onBack = () => {
		hideToast();
		const currentIndex = steps.indexOf(step);

		if (currentIndex <= 0) {
			router.push(SIGNUP_CHECK_PATH);
			return;
		}

		setStep(steps[currentIndex - 1]);
	};

	const renderStep = () => {
		switch (step) {
			case 'consent':
				return (
					<Consent
						key="consent"
						personalChecked={personalChecked}
						onChangePersonal={setPersonalChecked}
						termsChecked={termsChecked}
						onChangeTerms={setTermsChecked}
						marketingChecked={marketingChecked}
						onChangeMarketing={setMarketingConsent}
						theme={theme}
					/>
				);
			case 'name':
				return (
					<Name
						key="name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						isValid={isValidName}
						onValidChange={setIsValidName}
						theme={theme}
					/>
				);
			case 'email':
				return (
					<Email
						key="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						isValid={isValidEmail}
						onValidChange={setIsValidEmail}
						isDuplicateEmail={isDuplicateEmail}
						onDuplicateCheck={setIsDuplicateEmail}
						theme={theme}
					/>
				);
			case 'password':
				return (
					<Password
						key="password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						isValid={isValidPassword}
						onValidChange={(valid, reason) => {
							setIsValidPassword(valid);
							setPasswordValidationReason(reason ?? '');
						}}
						theme={theme}
						description="소셜 로그인 외에 이메일 로그인·기존 계정 연동에도 쓰여요. 특수문자 포함 8자 이상 입력해주세요!"
					/>
				);
			case 'phoneNumber':
				return (
					<PhoneNumber
						key="phoneNumber"
						value={phoneNumber}
						onChange={(e) => setPhoneNumber(e.target.value)}
						isValid={isValidPhone}
						onValidChange={setIsValidPhone}
						isDuplicatePhone={isDuplicatePhone}
						onDuplicateCheck={setIsDuplicatePhone}
						theme={theme}
						// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
						// description="카카오·구글 로그인과 별개로, 예매 확인·연락·알림을 위해 휴대폰 번호가 필요해요. 숫자만 입력해도 괜찮아요!"
						description="카카오 로그인과 별개로, 예매 확인·연락·알림을 위해 휴대폰 번호가 필요해요. 숫자만 입력해도 괜찮아요!"
					/>
				);
		}
	};

	const isBusy = isSubmitting || isPending;
	const prevIsBusy = useRef(false);

	useEffect(() => {
		if (!prevIsBusy.current && isBusy) {
			showSpinner();
		}
		if (prevIsBusy.current && !isBusy) {
			hideSpinner();
		}
		prevIsBusy.current = isBusy;
	}, [isBusy, showSpinner, hideSpinner]);

	if (sessionLoading || !session) {
		return null;
	}

	return (
		<div>
			<div className="flex justify-start mb-4">
				<Button
					theme="dark"
					padding="px-3 py-1.5 md:px-4 md:py-1"
					onClick={onBack}
					reverse={theme === 'normal'}
					light={theme !== 'normal'}
					className="font-semibold"
				>
					{step === 'consent' ? '뒤로가기' : '이전'}
				</Button>
			</div>

			<ProgressBar
				steps={steps}
				currentStep={steps.indexOf(step)}
				theme={theme}
			/>

			<AnimatePresence mode="wait">
				<motion.div
					key={`${step}Motion`}
					variants={{
						initial: { opacity: 1 },
						animate: { opacity: 1 },
						exit: { opacity: 0, transition: { duration: 0.1 } },
					}}
					initial="initial"
					animate="animate"
					exit="exit"
					className="mt-1"
				>
					{renderStep()}
				</motion.div>
			</AnimatePresence>

			<motion.div
				key={`${step}Button`}
				variants={step === 'consent' ? bottomUpDelay : bottomUp}
				initial="initial"
				animate="animate"
				className={clsx(
					'flex justify-stretch md:justify-end',
					['phoneNumber', 'email', 'password'].includes(step) ? 'mt-4 md:mt-6' : 'mt-8 md:mt-10',
				)}
			>
				<Button
					theme="dark"
					fontSize="text-md md:text-lg"
					padding="py-2.5 md:py-1.5"
					width="w-full md:w-1/2"
					onClick={onNext}
					reverse={theme === 'normal'}
					light={theme !== 'normal'}
					className="font-semibold"
					disabled={isBusy}
				>
					{step === 'phoneNumber' ? '가입하기' : '다음'}
				</Button>
			</motion.div>
		</div>
	);
};

export default SignupOnboardingClient;
