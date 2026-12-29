'use client';

import { useRef, useState } from 'react';
import clsx from 'clsx';
import Modal from '@/components/Modal';
import Button from '@/components/base/Button';
import CopyButton from '@/components/base/CopyButton';
import { StatusBadge } from '@/components/status/StatusBadge';
import { UserWithRoles } from '@/types/dto/user';
import { UserStatus } from '@/types/model/user';
import { UserRoleStatus, UserRoleStatusKo } from '@/types/model/userRole';
import { UserManagementInfo } from '@/types/model/userManagement';
import { formatPhoneNumber } from '@/util/phoneNumber';
import { formatKst, kstCalendarDayDiff } from '@/util/kstDateTime';
import { summarizeLoginMethods } from '@/util/loginMethod';
import { useAlert } from '@/providers/AlertProvider';
import { Theme } from '@/types/ui/theme';
import LoginMethodBadges from './LoginMethodBadges';
import AnonymizedBadge from './AnonymizedBadge';
import UserAnonymizeModal from './UserAnonymizeModal';
import useToast from '@/hooks/useToast';
import { useAdminConfirmUserEmail } from '@/hooks/api/useUsers';
import { getAdminConfirmUserEmailErrorMessage } from '@/api/userManagement';

interface UserRoleChangeModalProps {
  user: UserWithRoles;
  theme: Theme;
  onRoleChange: (userId: string, newRole: UserRoleStatus) => void | Promise<void>;
  onResendEmail: (email: string) => void;
  onClose: () => void;
  viewerRole: UserRoleStatus;
  managementInfo: UserManagementInfo | null;
  managementInfoAvailable: boolean;
}

const ROLE_OPTIONS = [
  { value: UserRoleStatus.Master, label: UserRoleStatusKo[UserRoleStatus.Master] },
  { value: UserRoleStatus.Manager, label: UserRoleStatusKo[UserRoleStatus.Manager] },
  { value: UserRoleStatus.Member, label: UserRoleStatusKo[UserRoleStatus.Member] },
  { value: UserRoleStatus.User, label: UserRoleStatusKo[UserRoleStatus.User] }
];

interface IdentifierRowProps {
  label: string;
  value: string | null;
  emptyText?: string;
  theme: string;
}

const IdentifierRow = ({ label, value, emptyText = '-', theme }: IdentifierRowProps) => (
  <div className="flex items-center justify-between gap-2">
    <div className="min-w-0 flex-1">
      <div className={clsx('text-xs', theme === 'normal' ? 'text-gray-600' : 'text-gray-300')}>{label}</div>
      {value ? (
        <div className="font-mono text-xs break-all">{value}</div>
      ) : (
        <div className="text-xs text-gray-400">{emptyText}</div>
      )}
    </div>
    {value && (
      <CopyButton
        text={value}
        successMessage={`${label}를 복사했어요`}
        ariaLabel={`${label} 복사`}
        theme={theme}
      />
    )}
  </div>
);

const UserRoleChangeModal = ({
  user,
  theme,
  onRoleChange,
  onResendEmail,
  onClose,
  viewerRole,
  managementInfo,
  managementInfoAvailable,
}: UserRoleChangeModalProps) => {
  const viewerIsMaster = viewerRole === UserRoleStatus.Master;
  const { showAlert } = useAlert();
  // 확인 창이 떠 있거나 변경을 처리하는 동안 역할 버튼 재클릭을 막는 잠금
  const roleChangeLockRef = useRef(false);
  const [isRoleChangePending, setIsRoleChangePending] = useState(false);
  const [isAnonymizeOpen, setIsAnonymizeOpen] = useState(false);
  const { showToast } = useToast();
  const confirmEmailMutation = useAdminConfirmUserEmail();
  // 확인 창이 떠 있거나 수동 인증을 처리하는 동안 중복 클릭·닫기를 막는 잠금
  const confirmEmailLockRef = useRef(false);
  const [isConfirmEmailPending, setIsConfirmEmailPending] = useState(false);

  const isDeleted = user.status === UserStatus.Deleted;
  const anonymizedAt = managementInfo?.anonymizedAt ?? user.anonymizedAt ?? null;
  const isAnonymized = !!anonymizedAt;
  const deletedAt = managementInfo?.deletedAt ?? user.deletedAt ?? null;
  const elapsedDays = deletedAt ? kstCalendarDayDiff(deletedAt, new Date().toISOString()) : null;
  const loginSummary = summarizeLoginMethods(managementInfo?.authMappings, user.emailVerified, managementInfoAvailable && !!managementInfo);

  const labelClass = theme === 'normal' ? 'text-gray-600' : 'text-gray-300';
  const sectionClass = theme === 'normal' ? 'border-gray-200' : theme === 'neon' ? 'border-green-500/20' : 'border-gray-700';
  const lockNoticeClass =
    theme === 'normal'
      ? 'bg-gray-50 text-gray-600 border border-gray-200'
      : theme === 'neon'
        ? 'bg-gray-900/50 text-gray-200 border border-gray-600'
        : 'bg-gray-800/50 text-gray-300 border border-gray-700';

  const handleRoleClick = async (newRole: UserRoleStatus) => {
    if (!viewerIsMaster) return;
    if (isDeleted) return;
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
    if (isRoleChangePending || isConfirmEmailPending || confirmEmailLockRef.current) return;
    onClose();
  };

  const isActiveMember = user.status === UserStatus.Active && deletedAt == null;
  const canResendEmail = loginSummary.unverifiedEmailOnly && !isDeleted;
  // MASTER + 활성 + 이메일 단독 + 미인증일 때만 수동 인증 완료를 보여준다
  const canManualConfirmEmail = viewerIsMaster && isActiveMember && loginSummary.unverifiedEmailOnly;

  const handleManualConfirmEmail = async () => {
    if (!canManualConfirmEmail) return;
    if (confirmEmailLockRef.current) return;
    confirmEmailLockRef.current = true;
    setIsConfirmEmailPending(true);
    try {
      const confirmed = await showAlert({
        type: 'confirm',
        title: '수동 인증 완료',
        message: `${user.name} (${user.email})\n본인 확인 후 수동으로 이메일 인증을 완료할까요?`,
      });
      if (!confirmed) return;

      const result = await confirmEmailMutation.mutateAsync(user.id);
      if (result.success) {
        showToast({
          message: result.reason === 'ALREADY_VERIFIED' ? '이미 이메일 인증이 완료된 회원이에요.' : '이메일 인증을 완료했어요.',
          iconType: 'success',
          autoCloseTime: 3000,
        });
      } else {
        showToast({
          message: '이메일 인증을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.',
          iconType: 'error',
          autoCloseTime: 4000,
        });
      }
    } catch (error) {
      console.error('수동 이메일 인증 실패:', error);
      showToast({
        message: getAdminConfirmUserEmailErrorMessage(error),
        iconType: 'error',
        autoCloseTime: 4000,
      });
    } finally {
      confirmEmailLockRef.current = false;
      setIsConfirmEmailPending(false);
    }
  };

  const manualConfirmClass =
    theme === 'normal'
      ? 'border border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100'
      : theme === 'neon'
        ? 'border border-yellow-300 bg-black/40 text-yellow-300 shadow-[0_0_8px_rgba(253,224,71,0.5)] hover:bg-yellow-300/10'
        : 'border border-amber-500/70 bg-amber-900/20 text-amber-200 hover:bg-amber-900/40';
  const showAnonymizeSection = viewerIsMaster && isDeleted;

  // 이메일 매핑이 따로 없고 소셜 연동도 없으면 이메일 가입 회원이라 user_id가 곧 이메일 로그인 auth id다.
  const emailAuthId = loginSummary.emailAuthIds[0]
    ?? (!loginSummary.unknown && loginSummary.socialAuthIds.length === 0 ? user.id : null);

  return (
    <>
      <Modal onClose={handleModalClose}>
        <div className="w-[calc(100vw-4rem)] max-w-md">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">사용자 관리</h2>
            <div className="flex flex-wrap items-center justify-end gap-1">
              <StatusBadge
                status={user.userRoles?.roles?.roleCode || UserRoleStatus.User}
                theme={theme}
                statusType="userRole"
                size="sm"
              />
              <StatusBadge status={user.status} theme={theme} statusType="user" size="sm" />
              {isAnonymized && <AnonymizedBadge theme={theme} />}
            </div>
          </div>

          {/* 기본 정보 */}
          <section className={clsx('border-b pb-4 mb-4', sectionClass)}>
            <h3 className="text-sm font-semibold mb-3">기본 정보</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className={clsx('text-sm', labelClass)}>이름</span>
                <span className="text-sm break-all text-right">{user.name}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className={clsx('text-sm', labelClass)}>이메일</span>
                <span className="text-sm break-all text-right">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className={clsx('text-sm', labelClass)}>핸드폰 번호</span>
                <span className="text-sm">{user.phoneNumber ? formatPhoneNumber(user.phoneNumber) : '-'}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className={clsx('text-sm', labelClass)}>마케팅 동의</span>
                <span className={clsx('text-sm', user.marketingConsent ? 'text-green-500' : 'text-red-500')}>
                  {user.marketingConsent ? '동의' : '거부'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className={clsx('text-sm', labelClass)}>가입일</span>
                <span className="text-sm">{formatKst(user.registerDate, 'YYYY-MM-DD')}</span>
              </div>
              {isDeleted && (
                <div className="flex items-center justify-between gap-3">
                  <span className={clsx('text-sm', labelClass)}>탈퇴일</span>
                  <span className="text-sm text-right">
                    {deletedAt
                      ? `${formatKst(deletedAt, 'YYYY-MM-DD')} (탈퇴 후 ${elapsedDays ?? 0}일 경과)`
                      : '탈퇴일을 확인할 수 없어요'}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* 식별자 */}
          <section className={clsx('border-b pb-4 mb-4', sectionClass)}>
            <h3 className="text-sm font-semibold mb-3">식별자</h3>
            <div className="space-y-3">
              <IdentifierRow label="user_id" value={user.id} theme={theme} />
              {loginSummary.unknown ? (
                <IdentifierRow label="auth_user_id" value={null} emptyText="로그인 정보를 불러오지 못했어요" theme={theme} />
              ) : (
                <>
                  <IdentifierRow
                    label="auth_user_id"
                    value={emailAuthId}
                    emptyText="- (연결된 이메일 로그인 계정 없음)"
                    theme={theme}
                  />
                  {loginSummary.socialAuthIds.map((item) => (
                    <IdentifierRow
                      key={item.authUserId}
                      label={`${item.provider === 'kakao' ? '카카오' : '구글'} auth id`}
                      value={item.authUserId}
                      theme={theme}
                    />
                  ))}
                </>
              )}
            </div>
          </section>

          {/* 로그인 수단 */}
          <section className={clsx('border-b pb-4 mb-4', sectionClass)}>
            <h3 className="text-sm font-semibold mb-3">로그인 수단</h3>
            <div className="flex items-center justify-between gap-3">
              <LoginMethodBadges summary={loginSummary} theme={theme} />
              <span className={clsx('text-xs', labelClass)}>
                이메일 인증: {user.emailVerified ? '완료' : '미완'}
              </span>
            </div>
            {canResendEmail && (
              <div className={clsx('mt-3 flex flex-col gap-2', canManualConfirmEmail && 'md:grid md:grid-cols-2')}>
                <Button
                  theme={theme === 'normal' ? 'normal' : 'dark'}
                  onClick={() => onResendEmail(user.email)}
                  disabled={isConfirmEmailPending}
                  fontSize="text-sm"
                  padding="px-3 py-2"
                  className="w-full font-semibold min-h-[44px]"
                >
                  인증 메일 재전송
                </Button>
                {canManualConfirmEmail && (
                  <button
                    type="button"
                    onClick={() => { void handleManualConfirmEmail(); }}
                    disabled={isConfirmEmailPending}
                    className={clsx(
                      'w-full px-3 py-2 rounded text-sm font-semibold min-h-[44px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                      manualConfirmClass,
                    )}
                  >
                    {isConfirmEmailPending ? '처리 중...' : '수동 인증 완료'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 권한 설정 */}
          {!hideRoleChange && (
            <section className={clsx(showAnonymizeSection ? clsx('border-b pb-4 mb-4', sectionClass) : 'mb-4')}>
              <h3 className="text-sm font-semibold mb-2">권한 설정</h3>
              {isDeleted ? (
                <div className={clsx('rounded p-3 text-sm', lockNoticeClass)}>
                  탈퇴한 회원은 역할을 바꿀 수 없어요.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {roleOptions.map((role) => (
                    <Button
                      key={role.value}
                      theme={user.userRoles?.roles?.roleCode === role.value ? 'neon' : (theme === 'normal' ? 'normal' : 'dark')}
                      onClick={() => { void handleRoleClick(role.value); }}
                      disabled={isRoleChangePending}
                      fontSize="text-sm"
                      padding="px-3 py-2"
                      className="w-full font-semibold min-h-[44px]"
                    >
                      {role.label}
                    </Button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 개인정보 파기 (MASTER, 탈퇴 회원) */}
          {showAnonymizeSection && (
            <section className="mb-4">
              <h3 className="text-sm font-semibold mb-2">개인정보 파기</h3>
              {isAnonymized ? (
                <div className={clsx('rounded p-3 text-sm', lockNoticeClass)}>
                  이미 개인정보가 파기됐어요 ({formatKst(anonymizedAt ?? '', 'YYYY-MM-DD')}).
                </div>
              ) : (
                <>
                  {(managementInfo?.unusedTicketCount ?? 0) > 0 && (
                    <p className={clsx('text-xs mb-2', labelClass)}>
                      미사용 티켓 {managementInfo?.unusedTicketCount}매가 있어요. 파기 전에 확인해 주세요.
                    </p>
                  )}
                  {(managementInfo?.pendingRefundCount ?? 0) > 0 && (
                    <p className="text-xs mb-2 text-red-400">
                      미완료 환불 요청 {managementInfo?.pendingRefundCount}건이 있어 파기할 수 없어요.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsAnonymizeOpen(true)}
                    className={clsx(
                      'w-full px-3 py-2 rounded text-sm font-semibold min-h-[44px] transition-colors cursor-pointer',
                      theme === 'normal'
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : theme === 'neon'
                          ? 'bg-red-600 text-white border border-red-400 shadow-[0_0_10px_rgba(248,113,113,0.6)]'
                          : 'bg-red-700 text-white hover:bg-red-600',
                    )}
                  >
                    개인정보 파기
                  </button>
                </>
              )}
            </section>
          )}

          <div className="flex justify-end">
            <Button
              theme='dark'
              reverse={theme === 'normal'}
              onClick={handleModalClose}
              disabled={isRoleChangePending || isConfirmEmailPending}
              fontSize='text-sm'
              padding='px-3 py-2'
              className='font-semibold min-h-[44px]'
            >
              닫기
            </Button>
          </div>
        </div>
      </Modal>

      {isAnonymizeOpen && showAnonymizeSection && !isAnonymized && (
        <UserAnonymizeModal
          user={user}
          managementInfo={managementInfo}
          theme={theme}
          onClose={() => setIsAnonymizeOpen(false)}
          onAnonymized={() => {
            setIsAnonymizeOpen(false);
            onClose();
          }}
        />
      )}
    </>
  );
};

export default UserRoleChangeModal;
