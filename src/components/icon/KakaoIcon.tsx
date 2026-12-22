interface KakaoIconProps {
	className?: string;
}

export const KakaoIcon = ({ className = '' }: KakaoIconProps) => (
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		fill="currentColor"
		className={className}
		aria-hidden="true"
	>
		<path d="M12 3C6.477 3 2 6.477 2 10.8c0 2.736 1.82 5.132 4.538 6.504-.197.726-.713 2.649-.818 3.066-.129.514.189.508.397.369.162-.108 2.589-1.766 3.642-2.478.549.078 1.113.12 1.691.12 5.523 0 10-3.477 10-7.8S17.523 3 12 3z" />
	</svg>
);

export default KakaoIcon;
