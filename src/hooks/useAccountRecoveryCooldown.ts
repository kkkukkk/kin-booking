'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** PT429 오류의 details는 다시 시도할 수 있을 때까지 남은 초(문자열)다. */
export const getAccountRecoveryRetrySeconds = (error: unknown): number | null => {
	if (!error || typeof error !== 'object') return null;
	const e = error as Record<string, unknown>;
	if (e.code !== 'PT429') return null;
	const details = e.details;
	const seconds = typeof details === 'number'
		? details
		: typeof details === 'string' && /^\d+(\.\d+)?$/.test(details.trim())
			? Number(details.trim())
			: NaN;
	// 값이 없거나 올바르지 않으면 기존 제한 안내와 같은 60초를 적용한다.
	return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
};

const useAccountRecoveryCooldown = () => {
	const [remainingSeconds, setRemainingSeconds] = useState(0);
	const deadlineRef = useRef(0);
	const timerRef = useRef<number | null>(null);
	const mountedRef = useRef(false);

	const clearTimer = useCallback(() => {
		if (timerRef.current !== null) {
			window.clearInterval(timerRef.current);
			timerRef.current = null;
		}
	}, []);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			deadlineRef.current = 0;
			clearTimer();
		};
	}, [clearTimer]);

	const startCooldown = (error: unknown) => {
		if (!mountedRef.current) return;
		const seconds = getAccountRecoveryRetrySeconds(error);
		if (seconds === null) return;
		clearTimer();
		deadlineRef.current = Date.now() + seconds * 1000;
		setRemainingSeconds(seconds);
		timerRef.current = window.setInterval(() => {
			const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
			setRemainingSeconds(remaining);
			if (remaining === 0) {
				deadlineRef.current = 0;
				clearTimer();
			}
		}, 250);
	};

	const isCoolingDown = () => deadlineRef.current > Date.now();

	return {
		cooldownSeconds: remainingSeconds,
		isCooldownActive: remainingSeconds > 0,
		isCoolingDown,
		startCooldown,
	};
};

export default useAccountRecoveryCooldown;
