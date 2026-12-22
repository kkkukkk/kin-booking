'use client';

import React, { useEffect, useState } from 'react';
import Input from '@/components/base/Input';
import Textarea from '@/components/base/Textarea';
import Modal from '@/components/Modal';
import Button from '@/components/base/Button';
import { TeamMemberViewDto } from '@/types/dto/teamMember';
import { TeamRoleEnum, TeamRoleKo, TeamRoleDisplayOrder } from '@/types/model/teamMember';
import { useUpdateTeamMember } from '@/hooks/api/useTeamMembers';
import useToast from '@/hooks/useToast';
import { useAppSelector } from '@/redux/hooks';
import { getPermissionErrorMessage } from '@/util/permissionError';

interface TeamMemberModalProps {
    member: TeamMemberViewDto | null;
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    /** 역할·순서·활성 등 관리 필드 노출 여부 (MASTER/MANAGER) */
    canManageTeam: boolean;
    /** 로그인한 사용자의 canonical user id (본인 행 판정용) */
    currentUserId: string | null;
}

const TeamMemberModal = ({ member, isOpen, onClose, onSuccess, canManageTeam, currentUserId }: TeamMemberModalProps) => {
    const { mutate: updateOwnProfile, isPending: isSavingProfile } = useUpdateTeamMember();
    const [profileForm, setProfileForm] = useState({ displayName: '', bio: '', instagramLink: '', youtubeLink: '' });

    // 뷰의 id는 team_members.user_id (본인 판정)
    const isOwnRow = !!member && !!currentUserId && member.id === currentUserId;

    useEffect(() => {
        if (member) {
            setProfileForm({
                displayName: member.displayName || '',
                bio: member.bio || '',
                instagramLink: member.instagramLink || '',
                youtubeLink: member.youtubeLink || '',
            });
        }
    }, [member]);

    const handleProfileSave = () => {
        if (!member || !isOwnRow) return;
        updateOwnProfile(
            {
                id: member.teamMemberId,
                data: { ...profileForm },
            },
            {
                onSuccess: () => {
                    showToast({ message: '팀원 정보가 업데이트되었습니다.', iconType: 'success', autoCloseTime: 3000 });
                    onSuccess();
                },
                onError: (err) => {
                    console.error('팀원 정보 수정 실패:', err);
                    showToast({ message: getPermissionErrorMessage(err) ?? '팀원 정보 수정에 실패했습니다.', iconType: 'error', autoCloseTime: 3000 });
                },
            }
        );
    };
    const { mutate: updateMember, isPending: isUpdating } = useUpdateTeamMember();
    const { showToast } = useToast();
    const theme = useAppSelector((state) => state.theme.current);

    const handleRoleChange = (newRole: TeamRoleEnum) => {
        if (!member) return;

        updateMember(
            {
                id: member.teamMemberId,
                data: {
                    teamRole: newRole,
                    displayOrder: TeamRoleDisplayOrder[newRole],
                }
            },
            {
                onSuccess: () => {
                    showToast({
                        message: '역할이 변경되었습니다.',
                        iconType: 'success',
                        autoCloseTime: 3000
                    });
                    onSuccess();
                },
                onError: (error) => {
                    console.error('역할 변경 실패:', error);
                    showToast({
                        message: getPermissionErrorMessage(error) ?? '역할 변경에 실패했습니다.',
                        iconType: 'error',
                        autoCloseTime: 3000
                    });
                },
            }
        );
    };

    // 테마별 텍스트 색상 함수
    const getTextColor = (baseColor: string, darkColor: string, neonColor: string) => {
        if (theme === 'dark') return darkColor;
        if (theme === 'neon') return neonColor;
        return baseColor;
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <div className="min-w-[250px] md:min-w-[400px] max-w-md">
                <div className="mb-6">
                    <h2 className={`text-xl font-bold ${getTextColor('text-gray-900', 'text-gray-100', 'text-gray-100')}`}>
                        멤버 역할 변경
                    </h2>
                    {member && (
                        <p className={`text-sm ${getTextColor('text-gray-600', 'text-gray-300', 'text-gray-300')} mt-1`}>
                            {member.displayName}의 역할을 변경합니다.
                        </p>
                    )}
                </div>

                {/* 본인 행: 일반 필드(표시 이름·소개·링크) 수정 */}
                {isOwnRow && (
                    <div className="space-y-4 mb-4">
                        <div>
                            <label className={`block text-sm font-medium ${getTextColor('text-gray-700', 'text-gray-200', 'text-gray-200')} mb-1`}>보여줄 이름</label>
                            <Input
                                theme={theme}
                                value={profileForm.displayName}
                                onChange={(e) => setProfileForm(prev => ({ ...prev, displayName: e.target.value }))}
                                className="w-full"
                                placeholder="보여줄 이름을 입력하세요."
                            />
                        </div>
                        <div>
                            <label className={`block text-sm font-medium ${getTextColor('text-gray-700', 'text-gray-200', 'text-gray-200')} mb-1`}>소개</label>
                            <Textarea
                                theme={theme}
                                value={profileForm.bio}
                                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setProfileForm(prev => ({ ...prev, bio: e.target.value }))}
                                className="w-full"
                                rows={3}
                                placeholder="팀원 소개를 입력하세요."
                            />
                        </div>
                        <div>
                            <label className={`block text-sm font-medium ${getTextColor('text-gray-700', 'text-gray-200', 'text-gray-200')} mb-1`}>Instagram</label>
                            <Input
                                theme={theme}
                                value={profileForm.instagramLink}
                                onChange={(e) => setProfileForm(prev => ({ ...prev, instagramLink: e.target.value }))}
                                className="w-full"
                                placeholder="Instagram 링크를 입력하세요."
                            />
                        </div>
                        <div>
                            <label className={`block text-sm font-medium ${getTextColor('text-gray-700', 'text-gray-200', 'text-gray-200')} mb-1`}>YouTube</label>
                            <Input
                                theme={theme}
                                value={profileForm.youtubeLink}
                                onChange={(e) => setProfileForm(prev => ({ ...prev, youtubeLink: e.target.value }))}
                                className="w-full"
                                placeholder="YouTube 링크를 입력하세요."
                            />
                        </div>
                        <div className="flex justify-end">
                            <Button
                                onClick={handleProfileSave}
                                className="px-4 py-2"
                                disabled={isSavingProfile}
                            >
                                저장
                            </Button>
                        </div>
                    </div>
                )}

                {/* 관리 필드(역할·순서)는 MASTER/MANAGER 전용 */}
                {canManageTeam && (
                <div className="space-y-4">
                    {/* 팀 역할 버튼들 */}
                    <div>
                        <label className={`block text-sm font-medium ${getTextColor('text-gray-700', 'text-gray-200', 'text-gray-200')} mb-2`}>
                            역할 선택
                        </label>
                        <div className="grid grid-cols-1 gap-2">
                            {Object.entries(TeamRoleKo).map(([role, label]) => (
                                <Button
                                    key={role}
                                    theme={member?.teamRole === role ? 'neon' : 'normal'}
                                    onClick={() => handleRoleChange(role as TeamRoleEnum)}
                                    fontSize="text-sm"
                                    padding="px-3 py-2"
                                    className="w-full"
                                    disabled={isUpdating}
                                >
                                    {label}
                                </Button>
                            ))}
                        </div>
                    </div>
                </div>
                )}

                {/* 닫기 버튼 */}
                <div className="flex justify-end mt-6">
                    <Button
                        onClick={onClose}
                        className="px-4 py-2"
                        disabled={isUpdating}
                    >
                        닫기
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

export default TeamMemberModal;
