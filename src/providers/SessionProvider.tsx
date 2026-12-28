'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Session, User } from '@supabase/supabase-js';
import { clearRecoverySession, isRecoveryHashInUrl, markRecoverySession } from '@/util/recoverySession';

interface SessionContextProps {
	session: Session | null;
	user: User | null;
	isLoggedIn: boolean;
	loading: boolean;
}

const SessionContext = createContext<SessionContextProps>({
	session: null,
	user: null,
	isLoggedIn: false,
	loading: true,
});

export const SessionProvider = ({ children }: { children: React.ReactNode }) => {
	const [session, setSession] = useState<Session | null>(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		// 0. recovery 링크로 들어왔으면 표시 (hash는 이미 지워졌을 수 있어 시작 시점 캡처와 함께 사용)
		if (isRecoveryHashInUrl()) {
			markRecoverySession();
		}

		// 1. 초기 세션 불러오기
		supabase.auth.getSession().then(({ data }) => {
			setSession(data.session);
			setLoading(false);
		});

		// 2. 로그인/로그아웃 상태 변경 감지
		const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
			// INITIAL_SESSION/SIGNED_IN은 recovery 직후에도 올 수 있어 표시를 지우지 않는다.
			if (event === 'PASSWORD_RECOVERY') {
				markRecoverySession();
			} else if (event === 'SIGNED_OUT') {
				clearRecoverySession();
			}
			setSession(session);
		});

		return () => {
			listener?.subscription.unsubscribe();
		};
	}, []);

	return (
		<SessionContext.Provider
			value={{
				session,
				user: session?.user ?? null,
				isLoggedIn: !!session,
				loading,
			}}
		>
			{children}
		</SessionContext.Provider>
	);
};

export const useSessionContext = () => useContext(SessionContext);