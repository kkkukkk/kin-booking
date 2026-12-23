/**
 * /admin 페이지별 접근 규칙 표 (한 곳에서 관리).
 *
 * - 'staff'         : 관리자(MASTER/MANAGER/MEMBER) 누구나
 * - 'masterManager' : MASTER/MANAGER 전용. MEMBER가 URL로 직접 들어오면 '권한 없음' 화면
 *
 * 표에 없는 /admin 하위 경로는 기본값 'staff'(관리자면 접근 가능)로 본다.
 * 더 구체적인 경로(긴 prefix)가 먼저 적용된다.
 */
export type AdminPageAccess = 'staff' | 'masterManager';

export interface AdminPageRule {
	/** 경로 prefix (정확히 일치하거나 `${prefix}/`로 시작하는 경로에 적용) */
	prefix: string;
	access: AdminPageAccess;
	label: string;
	note?: string;
}

export const ADMIN_PAGE_RULES: AdminPageRule[] = [
	{ prefix: '/admin', access: 'staff', label: '대시보드' },
	{ prefix: '/admin/events', access: 'staff', label: '공연 관리(목록)', note: '목록 보기는 MEMBER 가능. 공연 추가·종료 버튼은 MM만' },
	{ prefix: '/admin/events/create', access: 'masterManager', label: '공연 등록' },
	{ prefix: '/admin/events/', access: 'staff', label: '공연 상세', note: '상세 보기는 MEMBER 가능. 수정은 같은 페이지 안의 모드(별도 URL 없음)라 페이지 안에서 MM만 진입·사용, 삭제·완료 버튼도 MM만' },
	{ prefix: '/admin/reservations', access: 'staff', label: '예매 관리' },
	{ prefix: '/admin/tickets', access: 'staff', label: '티켓 관리' },
	{ prefix: '/admin/transfer-history', access: 'staff', label: '양도 이력' },
	{ prefix: '/admin/users', access: 'staff', label: '사용자 관리', note: '역할 변경은 MM만(모달 안에서 제한)' },
	{ prefix: '/admin/team-members', access: 'staff', label: '멤버 관리', note: 'MEMBER도 본인 행 일반 필드 편집 가능 → 페이지는 staff' },
	{ prefix: '/admin/payment-accounts', access: 'masterManager', label: '계좌 관리(입금 계좌)' },
	{ prefix: '/admin/payment-history', access: 'staff', label: '입/출금 이력' },
	{ prefix: '/admin/entry-check', access: 'staff', label: '입장 확인' },
	{ prefix: '/admin/qr-scanner', access: 'staff', label: 'QR 스캔' },
	{ prefix: '/admin/notifications', access: 'staff', label: '알림/SMS' },
	{ prefix: '/admin/settings', access: 'masterManager', label: '설정' },
];

const normalize = (pathname: string) => {
	if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
	return pathname;
};

/** 경로에 적용되는 규칙 (가장 긴 prefix 우선) */
export const getAdminPageRule = (pathname: string): AdminPageRule | null => {
	const path = normalize(pathname);
	const sorted = [...ADMIN_PAGE_RULES].sort((a, b) => b.prefix.length - a.prefix.length);
	for (const rule of sorted) {
		if (rule.prefix.endsWith('/')) {
			// '/admin/events/' 처럼 하위 경로 전용
			if (path.startsWith(rule.prefix) && path.length > rule.prefix.length) return rule;
			continue;
		}
		if (path === rule.prefix || path.startsWith(`${rule.prefix}/`)) return rule;
	}
	return null;
};

export const getAdminPageAccess = (pathname: string): AdminPageAccess =>
	getAdminPageRule(pathname)?.access ?? 'staff';
