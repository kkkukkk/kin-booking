'use client';

import { useRef, useState } from 'react';
import Modal from '@/components/Modal';
import Button from '@/components/base/Button';
import { UserWithRoles } from '@/types/dto/user';
import { UserRoleStatus, UserRoleStatusKo } from '@/types/model/userRole';
import { formatPhoneNumber } from '@/util/phoneNumber';
import { useAlert } from '@/providers/AlertProvider';

interface UserRoleChangeModalProps {
  user: UserWithRoles;
  theme: string;
  onRoleChange: (userId: string, newRole: UserRoleStatus) => void | Promise<void>;
  onResendEmail: (email: string) => void;
  onClose: () => void;
  viewerRole: UserRoleStatus;
}

const ROLE_OPTIONS = [
  { value: UserRoleStatus.Master, label: UserRoleStatusKo[UserRoleStatus.Master] },
  { value: UserRoleStatus.Manager, label: UserRoleStatusKo[UserRoleStatus.Manager] },
  { value: UserRoleStatus.Member, label: UserRoleStatusKo[UserRoleStatus.Member] },
  { value: UserRoleStatus.User, label: UserRoleStatusKo[UserRoleStatus.User] }
];

const UserRoleChangeModal = ({ user, theme, onRoleChange, onResendEmail, onClose, viewerRole }: UserRoleChangeModalProps) => {
  const viewerIsMaster = viewerRole === UserRoleStatus.Master;
  const { showAlert } = useAlert();
  // 확인 창이 떠 있거나 변경을 처리하는 동안 역할 버튼 재클릭을 막는 잠금
  const roleChangeLockRef = useRef(false);
  const [isRoleChangePending, setIsRoleChangePending] = useState(false);

  const handleRoleClick = async (newRole: UserRoleStatus) => {
    if (!viewerIsMaster) return;
    if (roleChangeLockRef.current) return;
    if (user.userRoles?.roles?.roleCode === newRole) return;
    roleChangeLockRef.current = true;
    setIsRoleChangePending(true);
    try {
      const confirmed = await showAlert({
        type: 'confirm',
        title: '사용자 권한 변경',
        message: `${user.name}님의 역할을 ${UserRoleStatusKo[newRole]}(으)로 바꿀까요?`,
      });
      if (confirmed) {
        await onRoleChange(user.id, newRole);
      }
    } finally {
      roleChangeLockRef.current = false;
      setIsRoleChangePending(false);
    }
  };
  // 방어적 가드: MASTER/MANAGER 버튼은 호출자가 MASTER일 때만 보여준다 (MASTER가 아니면 MASTER·MANAGER 선택지 제외)
  const roleOptions = viewerIsMaster
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter(role => role.value !== UserRoleStatus.Master && role.value !== UserRoleStatus.Manager);
  // MASTER가 아니면 역할 변경 창 자체가 열리지 않지만, 혹시 열려도 역할 변경 UI는 숨긴다
  const hideRoleChange = !viewerIsMaster;

  // 역할 변경 처리 중에는 닫기 버튼·X·ESC로 모달이 닫히지 않게 한다.
  const handleModalClose = () => {
    if (isRoleChangePending) return;
    onClose();
  };

  return (
    <Modal onClose={handleModalClose}>
      <div className='min-w-xs max-w-sm'>
        <div className="mb-4">
          <h2 className="text-lg font-bold">사용자 권한 변경</h2>
        </div>

        {/* 사용자 기본 정보 */}
        <div className="space-y-3 mb-4">
          <div className="flex items-center justify-between">
            <span className={`text-sm ${theme === 'normal' ? 'text-gray-600' : theme === 'dark' ? 'text-gray-300' : 'text-gray-300'}`}>이름:</span>
            <span className="text-sm">{user.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${theme === 'normal' ? 'text-gray-600' : theme === 'dark' ? 'text-gray-300' : 'text-gray-300'}`}>이메일:</span>
            <span className="text-sm">{user.email}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${theme === 'normal' ? 'text-gray-600' : theme === 'dark' ? 'text-gray-300' : 'text-gray-300'}`}>핸드폰 번호:</span>
            <span className="text-sm">{formatPhoneNumber(user.phoneNumber)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className={`text-sm ${theme === 'normal' ? 'text-gray-600' : theme === 'dark' ? 'text-gray-300' : 'text-gray-300'}`}>이메일 인증:</span>
            <span className={`text-sm ${user.emailVerified ? 'text-green-500' : 'text-red-500'}`}>
              {user.emailVerified ? '완료' : '미완'}
            </span>
          </div>
        </div>

        {/* 권한 설정 */}
        {!hideRoleChange && (
        <div className="mb-4">
          <label className="block text-sm font-medium mb-2">권한 설정</label>
          <div className="grid grid-cols-2 gap-2">
            {roleOptions.map((role) => (
              <Button
                key={role.value}
                theme={user.userRoles?.roles?.roleCode === role.value ? 'neon' : (theme === 'normal' ? 'normal' : 'dark')}
                onClick={() => { void handleRoleClick(role.value); }}
                disabled={isRoleChangePending}
                fontSize="text-sm"
                padding="px-3 py-2"
                className="w-full font-semibold"
              >
                {role.label}
              </Button>
            ))}
          </div>
        </div>
        )}

        {/* 인증 메일 재전송 버튼 (미인증 사용자만) */}
        {!user.emailVerified && (
          <div className="mb-4">
            <Button
              theme={theme === 'normal' ? 'normal' : 'dark'}
              onClick={() => onResendEmail(user.email)}
              fontSize="text-sm"
              padding="px-3 py-2"
              className="w-full font-semibold"
            >
              인증 메일 재전송
            </Button>
          </div>
        )}
        
        <div className="flex justify-end">
          <Button
            theme='dark'
            reverse={theme === 'normal'}
            onClick={handleModalClose}
            disabled={isRoleChangePending}
            fontSize='text-sm'
            padding='px-3 py-1.5 md:py-1'
            className='font-semibold'
          >
            닫기
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default UserRoleChangeModal;
