import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
	MAINTENANCE_BYPASS_COOKIE,
	createMaintenanceBypassDigest,
	getMaintenanceBypassCookieClearOptions,
	getMaintenanceBypassCookieOptions,
	getMaintenanceBypassToken,
	isMaintenanceBypassCookieValid,
	isMaintenanceBypassTokenMatch,
	isMaintenanceForceEnabled,
	isSiteMaintenanceEnabled,
} from '@/lib/maintenance';

const MAINTENANCE_PATH = '/maintenance';
const BYPASS_PARAM = 'bypass';
const BYPASS_CLEAR_VALUE = 'clear';

const isStaticAsset = (pathname: string) =>
	pathname.startsWith('/_next') ||
	pathname.startsWith('/fabicon') ||
	pathname.startsWith('/images') ||
	/\.(?:ico|png|jpg|jpeg|svg|gif|webp|json|txt|xml|woff2?)$/i.test(pathname);

const isMaintenanceBypass = (pathname: string) =>
	pathname === MAINTENANCE_PATH ||
	pathname.startsWith('/admin') ||
	pathname === '/login' ||
	pathname.startsWith('/auth') ||
	isStaticAsset(pathname);

/** bypass 쿼리만 제거한 URL */
const urlWithoutBypass = (request: NextRequest, pathname?: string) => {
	const url = request.nextUrl.clone();
	if (pathname) url.pathname = pathname;
	url.searchParams.delete(BYPASS_PARAM);
	return url;
};

export async function middleware(request: NextRequest) {
	const { pathname } = request.nextUrl;

	if (!isStaticAsset(pathname)) {
		const bypassParam = request.nextUrl.searchParams.get(BYPASS_PARAM);

		// 우회 해제: 점검 여부·비상 차단 여부와 상관없이 쿠키만 지우고 bypass 쿼리를 제거한다.
		// 접근 허용이 아니므로 비상 차단(MAINTENANCE_FORCE=true)도 그대로 유지된다.
		if (bypassParam === BYPASS_CLEAR_VALUE) {
			const response = NextResponse.redirect(urlWithoutBypass(request));
			response.cookies.set(MAINTENANCE_BYPASS_COOKIE, '', getMaintenanceBypassCookieClearOptions());
			return response;
		}

		// 비상 차단에서는 우회 링크를 처리하지 않고 기존 차단 흐름만 따른다.
		if (bypassParam !== null && !isMaintenanceForceEnabled()) {
			const maintenanceEnabled = await isSiteMaintenanceEnabled();
			if (maintenanceEnabled) {
				const token = getMaintenanceBypassToken();
				if (token && (await isMaintenanceBypassTokenMatch(bypassParam))) {
					// 점검 안내 페이지에서 들어왔으면 홈으로 보낸다.
					const target = urlWithoutBypass(request, pathname === MAINTENANCE_PATH ? '/' : undefined);
					const response = NextResponse.redirect(target);
					response.cookies.set(
						MAINTENANCE_BYPASS_COOKIE,
						await createMaintenanceBypassDigest(token),
						getMaintenanceBypassCookieOptions(),
					);
					return response;
				}
			}
			// 토큰 불일치·미설정, 또는 점검 중이 아님: 쿠키 없이 bypass 쿼리만 제거해 토큰이 URL에 남지 않게 한다.
			return NextResponse.redirect(urlWithoutBypass(request));
		}
	}

	const maintenanceEnabled = await isSiteMaintenanceEnabled();
	if (maintenanceEnabled && !isMaintenanceBypass(pathname)) {
		// 비상 차단이 아닐 때만 유효한 우회 쿠키로 통과시킨다.
		if (!isMaintenanceForceEnabled()) {
			const cookieValue = request.cookies.get(MAINTENANCE_BYPASS_COOKIE)?.value;
			if (await isMaintenanceBypassCookieValid(cookieValue)) {
				return NextResponse.next();
			}
		}
		return NextResponse.redirect(new URL(MAINTENANCE_PATH, request.url));
	}

	return NextResponse.next();
}

export const config = {
	matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
