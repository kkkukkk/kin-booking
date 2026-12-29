import { ReactNode } from 'react';

// 안쪽 요소에 여백을 추가해 기존 상단 마진의 병합을 유지한다.
const FriendEmptyState = ({ children }: { children: ReactNode }) => (
  <div className="text-center [&>div:first-child]:pt-7">{children}</div>
);

export default FriendEmptyState;
