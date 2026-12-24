import React, { useMemo, useRef, memo } from 'react';
import { View, StyleSheet, TouchableOpacity, Image, TextInput, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import { TactilePressable } from '../MotionPrimitives';
import { FONTS } from '../../constants/themes';
import { useThemeVisuals } from '../../context/ThemeContext';

const ProfileSection = ({
    avatar,
    avatarColor,
    userName,
    editable = false,
    onChangeName,
    onNameBlur,
    onAvatarPress,
    onEditPress,
}) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    const inputRef = useRef(null);
    const isCustomPhoto =
        avatar && typeof avatar === 'string' && avatar.startsWith('data:image');

    return (
        <View style={styles.container}>
            {/* Avatar with glowing ring */}
            <TactilePressable
                style={styles.avatarWrapper}
                onPress={onAvatarPress}
                scaleTo={0.94}
                haptic="light"
                accessibilityLabel="Change avatar"
            >
                <View style={styles.avatarRing}>
                    <View
                        style={[
                            styles.avatarInner,
                            !isCustomPhoto && {
                                backgroundColor: avatarColor || '#1E293B',
                            },
                        ]}
                    >
                        {isCustomPhoto ? (
                            <Image
                                source={{ uri: avatar }}
                                style={styles.avatarImage}
                            />
                        ) : avatar?.emoji ? (
                            <NeonText size={44}>
                                {avatar.emoji}
                            </NeonText>
                        ) : (
                            <Feather name="user" size={44} color={isGlass ? COLORS.textSecondary : '#8B8FA3'} />
                        )}
                    </View>
                </View>
                {/* Online green dot */}
                <View style={styles.onlineDot} />
            </TactilePressable>

            {/* Single unified username pill (inline editable for guests, profile link for signed-in users) */}
            {editable ? (
                <TouchableOpacity
                    onPress={() => inputRef.current?.focus()}
                    activeOpacity={0.85}
                    style={styles.usernameTouchable}
                >
                    <GlassView material="control" radius={isGlass ? 999 : 10} style={styles.usernamePill}>
                        <TextInput
                            ref={inputRef}
                            nativeID="home-player-name"
                            accessibilityLabel="Player name"
                            style={styles.usernameInput}
                            value={userName}
                            onChangeText={onChangeName}
                            onEndEditing={onNameBlur}
                            placeholder="Enter your name..."
                            placeholderTextColor={COLORS.textMuted}
                            maxLength={20}
                            returnKeyType="done"
                        />
                        <Feather
                            name="edit-2"
                            size={14}
                            color={isGlass ? COLORS.textSecondary : '#8B8FA3'}
                            style={styles.editIcon}
                        />
                    </GlassView>
                </TouchableOpacity>
            ) : (
                <TactilePressable
                    onPress={onEditPress}
                    scaleTo={0.95}
                    haptic="light"
                    glassHighlight={isGlass}
                    highlightRadius={999}
                    style={styles.usernameTouchable}
                    accessibilityLabel="Edit profile"
                >
                    <GlassView material="control" radius={isGlass ? 999 : 10} style={styles.usernamePill}>
                        <NeonText
                            size={16}
                            weight="bold"
                            color={COLORS.white}
                            style={styles.usernameText}
                            numberOfLines={1}
                        >
                            {userName || 'GUEST'}
                        </NeonText>
                        <Feather
                            name="edit-2"
                            size={14}
                            color={isGlass ? COLORS.textSecondary : '#8B8FA3'}
                            style={styles.editIcon}
                        />
                    </GlassView>
                </TactilePressable>
            )}
        </View>
    );
};

const getRankTitle = (level) => {
    if (level >= 50) return 'LEGENDARY';
    if (level >= 40) return 'DIAMOND ELITE';
    if (level >= 30) return 'PLATINUM';
    if (level >= 20) return 'GOLD';
    if (level >= 10) return 'SILVER';
    return 'ROOKIE';
};

// Re-export the helper
ProfileSection.getRankTitle = getRankTitle;

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    container: {
        alignItems: 'center',
        paddingTop: 22,
        paddingBottom: 18,
    },
    avatarWrapper: {
        position: 'relative',
        marginBottom: 16,
    },
    avatarRing: {
        width: 104,
        height: 104,
        borderRadius: 52,
        borderWidth: isGlass ? 2 : 3,
        borderColor: isGlass ? 'rgba(255, 255, 255, 0.36)' : COLORS.neonCyan,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: COLORS.neonCyan,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isGlass ? 0 : 0.6,
        shadowRadius: isGlass ? 0 : 12,
        elevation: isGlass ? 0 : 8,
    },
    avatarInner: {
        width: 94,
        height: 94,
        borderRadius: 47,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarImage: {
        width: 94,
        height: 94,
        borderRadius: 47,
    },
    onlineDot: {
        position: 'absolute',
        bottom: 6,
        right: 6,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: '#22C55E',
        borderWidth: 3,
        borderColor: COLORS.deepNightBlack,
    },
    usernameTouchable: {
        maxWidth: '82%',
    },
    usernamePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: isGlass ? 999 : 10,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        paddingHorizontal: isGlass ? 18 : 16,
        paddingVertical: 8,
        minWidth: 170,
        justifyContent: 'center',
    },
    usernameText: {
        letterSpacing: 1.5,
        flexShrink: 1,
    },
    usernameInput: {
        color: COLORS.white,
        fontFamily: FONTS.bold,
        fontSize: 16,
        letterSpacing: 1,
        textAlign: 'center',
        minWidth: 120,
        flexShrink: 1,
        paddingVertical: 0,
        paddingHorizontal: 2,
        ...(Platform.OS === 'web' && { outlineStyle: 'none', position: 'relative', zIndex: 2 }),
    },
    editIcon: {
        marginLeft: 8,
    },
});

export default memo(ProfileSection);
