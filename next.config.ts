import type { NextConfig } from "next";

/** Prefer STORAGE_URL; fall back to SUPABASE_URL origin. Never hardcode a project host. */
function supabaseStorageRemotePattern(): {
	protocol: 'https';
	hostname: string;
	port: string;
	pathname: string;
} | null {
	const raw = (process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.protocol !== 'https:' || !url.hostname) return null;
		return {
			protocol: 'https',
			hostname: url.hostname,
			port: '',
			pathname: '/storage/v1/object/public/**',
		};
	} catch {
		return null;
	}
}

const storageRemotePattern = supabaseStorageRemotePattern();

const nextConfig: NextConfig = {
	images: {
		unoptimized: true,
		remotePatterns: storageRemotePattern ? [storageRemotePattern] : [],
	},
	// CSS 최적화 설정
	experimental: {
		optimizeCss: true,
		// CSS 번들링 최적화
		optimizePackageImports: ['@fontsource/pretendard'],
	},
	// CSS 번들링 최적화
	compiler: {
		removeConsole: process.env.NODE_ENV === 'production',
	},
	// CSS 로딩 최적화
	webpack: (config, { dev, isServer }) => {
		if (!dev && !isServer) {
			// 프로덕션에서 CSS 최적화
			config.optimization.splitChunks.cacheGroups.styles = {
				name: 'styles',
				test: /\.(css|scss)$/,
				chunks: 'all',
				enforce: true,
			};
		}
		return config;
	},
};

export default nextConfig;
