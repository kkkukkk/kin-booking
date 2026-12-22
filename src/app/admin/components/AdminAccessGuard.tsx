'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Spinner from '@/components/spinner/Spinner';
import { useAdminAuth } from '@/hooks/useAdminAuth';

/**
 * /admin 공통 접근 가드.
 * - 역할 로딩 중: 스피너만 표시(관리자 내용이 깜빡이지 않게)
 * - 관리자(MASTER/MANAGER/MEMBER)가 아님: '권한 없음'
 * - MASTER/MANAGER 전용 페이지(useAdminAuth.canAccessAdminPath 기준)에 MEMBER 접근: '권한 없음'
 */
const AdminNoPermission = ({ message, href, linkLabel }: { message: string; href: string; linkLabel: string }) => (
	<div className="flex items-center justify-center min-h-screen p-6">
		<div className="text-center">
			<h1 className="text-2xl font-bold mb-3">권한 없음</h1>
			<p className="text-gray-400 mb-6">{message}</p>
			<Link href={href} className="inline-block px-4 py-2 rounded-lg border border-gray-500 text-sm hover:bg-gray-500/10">
				{linkLabel}
			</Link>
		</div>
	</div>
);

const AdminAccessGuard = ({ children }: { children: React.ReactNode }) => {
	const pathname = usePathname();
	const { isLoading, canViewAdmin, canAccessAdminPath } = useAdminAuth();

	if (isLoading) {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<Spinner size={80} color="var(--neon-green)" />
			</div>
		);
	}

	if (!canViewAdmin) {
		return <AdminNoPermission message="관리자만 접근할 수 있는 페이지입니다." href="/" linkLabel="홈으로 이동" />;
	}

	if (!canAccessAdminPath(pathname)) {
		return <AdminNoPermission message="이 페이지는 마스터 또는 매니저만 접근할 수 있습니다." href="/admin" linkLabel="대시보드로" />;
	}

	return <>{children}</>;
};

export default AdminAccessGuard;
