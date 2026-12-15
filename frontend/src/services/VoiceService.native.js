// VoiceService.native.js - Agora SDK voice chat implementation for mobile
import { Platform, PermissionsAndroid } from 'react-native';
import Constants from 'expo-constants';

const AGORA_APP_ID = 'f258296bc0cd4d729d2a1f2f8b8df5b2';

const BACKEND_URL =
    process.env.EXPO_PUBLIC_API_URL ||
    Constants.expoConfig?.extra?.apiUrl ||
    'https://playrave-59ud.onrender.com';

const isExpoGo =
    Constants.executionEnvironment === 'storeClient' ||
    Constants.appOwnership === 'expo';

let _agoraSdk = null;

function getAgoraSdk() {
    // react-native-agora requires a custom native build and is not included in Expo Go.
    if (isExpoGo) return null;
    if (_agoraSdk) return _agoraSdk;
    try {
        const mod = require('react-native-agora');
        if (mod && typeof mod.createAgoraRtcEngine === 'function') {
            _agoraSdk = mod;
            return _agoraSdk;
        }
    } catch (_) {
        // Native module unavailable (e.g., Expo Go)
    }
    return null;
}

async function ensureMicPermission() {
    if (Platform.OS !== 'android') return true;
    try {
        const alreadyGranted = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        );
        if (alreadyGranted) return true;
        const status = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
                title: 'Microphone Permission',
                message: 'PlayRave needs microphone access for in-game voice chat.',
                buttonPositive: 'Allow',
                buttonNegative: 'Cancel',
            }
        );
        return status === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
        console.warn('VoiceService: Android permission check failed:', err?.message);
        return false;
    }
}

class VoiceService {
    constructor() {
        this.engine = null;
        this.isJoined = false;
        this.isMuted = false;
        this.channelName = null;
        this.onUserJoined = null;
        this.onUserLeft = null;
        this.onAudioVolumeIndication = null;
        this.isInitialized = false;
        this.listeners = new Set();
    }

    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    _notify() {
        const snapshot = {
            isInitialized: this.isInitialized,
            isJoined: this.isJoined,
            isMuted: this.isMuted,
            channelName: this.channelName,
        };
        this.listeners.forEach((cb) => {
            try { cb(snapshot); } catch (_) { /* ignore listener errors */ }
        });
    }

    async init() {
        if (this.isInitialized) return true;
        const sdk = getAgoraSdk();
        if (!sdk) {
            return false;
        }
        try {
            const { createAgoraRtcEngine, ChannelProfileType, ClientRoleType } = sdk;
            this.engine = createAgoraRtcEngine();
            this.engine.initialize({
                appId: AGORA_APP_ID,
            });

            this.engine.registerEventHandler({
                onJoinChannelSuccess: (_connection, _elapsed) => {
                    console.log('VoiceService: Native Joined channel');
                    this.isJoined = true;
                    this.engine?.muteLocalAudioStream(this.isMuted);
                    this._notify();
                },
                onLeaveChannel: () => {
                    this.isJoined = false;
                    this._notify();
                },
                onUserJoined: (_connection, remoteUid, _elapsed) => {
                    console.log('VoiceService: Native User joined:', remoteUid);
                    if (this.onUserJoined) this.onUserJoined({ uid: remoteUid });
                },
                onUserOffline: (_connection, remoteUid, _reason) => {
                    console.log('VoiceService: Native User left:', remoteUid);
                    if (this.onUserLeft) this.onUserLeft({ uid: remoteUid });
                },
                onAudioVolumeIndication: (_connection, speakers, _totalVolume) => {
                    if (this.onAudioVolumeIndication) {
                        const volumes = speakers.map(s => ({
                            uid: s.uid === 0 ? 'local' : s.uid,
                            level: s.volume
                        }));
                        this.onAudioVolumeIndication(volumes);
                    }
                }
            });

            this.engine.enableAudio();
            this.engine.setChannelProfile(ChannelProfileType.ChannelProfileLiveBroadcasting);
            this.engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);
            this.engine.enableAudioVolumeIndication(200, 3, true);

            this.isInitialized = true;
            this._notify();
            return true;
        } catch (error) {
            console.error('VoiceService: Native Init Error', error);
            return false;
        }
    }

    async joinChannel(channelName, uid = 0) {
        if (!this.isInitialized) {
            const ready = await this.init();
            if (!ready || !this.engine) return false;
        }
        const sdk = getAgoraSdk();
        if (!sdk || !this.engine) return false;

        if (this.isJoined && this.channelName === channelName) {
            return true;
        }

        const hasPermission = await ensureMicPermission();
        if (!hasPermission) {
            return false;
        }

        try {
            const { ChannelProfileType, ClientRoleType } = sdk;
            let token = '';
            try {
                const resp = await fetch(
                    `${BACKEND_URL}/api/agora/token?channel=${encodeURIComponent(channelName)}&uid=${uid || 0}`
                );
                if (resp.ok) {
                    const data = await resp.json();
                    token = data.token || '';
                }
            } catch (tokenErr) {
                console.warn('VoiceService: Native Token fetch failed:', tokenErr.message);
            }

            if (this.isJoined && this.channelName && this.channelName !== channelName) {
                this.engine.leaveChannel();
            }

            this.isMuted = false;
            this.engine.enableLocalAudio(true);
            this.engine.joinChannel(token, channelName, uid, {
                channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting,
                clientRoleType: ClientRoleType.ClientRoleBroadcaster,
                publishMicrophoneTrack: true,
                autoSubscribeAudio: true,
            });
            this.engine.muteLocalAudioStream(false);

            this.channelName = channelName;
            this.isJoined = true;
            this._notify();
            return true;
        } catch (error) {
            console.error('VoiceService: Native Join Error', error);
            return false;
        }
    }

    async rejoinChannel() {
        if (!this.isInitialized || !this.engine || !this.channelName) {
            return false;
        }
        if (this.isJoined) {
            try {
                this.engine.muteLocalAudioStream(this.isMuted);
            } catch (_) { /* non-fatal */ }
            return true;
        }
        return await this.joinChannel(this.channelName);
    }

    async restartMicTrack() {
        if (!this.isInitialized || !this.engine || !this.isJoined) {
            return;
        }
        try {
            this.engine.enableLocalAudio(true);
            this.engine.muteLocalAudioStream(this.isMuted);
        } catch (error) {
            console.warn('VoiceService: Native restartMicTrack failed:', error?.message);
        }
    }

    async leaveChannel() {
        if (!this.isInitialized || !this.isJoined) return true;
        try {
            this.engine.leaveChannel();
            this.isJoined = false;
            this.isMuted = false;
            this.channelName = null;
            this._notify();
            return true;
        } catch (error) {
            console.error('VoiceService: Native Leave Error', error);
            return false;
        }
    }

    toggleMute() {
        if (!this.isInitialized || !this.engine || !this.isJoined) return this.isMuted;
        try {
            this.isMuted = !this.isMuted;
            this.engine.muteLocalAudioStream(this.isMuted);
            this._notify();
            return this.isMuted;
        } catch (error) {
            console.error('VoiceService: Native Mute Error', error);
            return this.isMuted;
        }
    }

    setCallbacks({ onUserJoined, onUserLeft, onAudioVolumeIndication }) {
        if (onUserJoined) this.onUserJoined = onUserJoined;
        if (onUserLeft) this.onUserLeft = onUserLeft;
        if (onAudioVolumeIndication) this.onAudioVolumeIndication = onAudioVolumeIndication;
    }

    isAvailable() {
        return Boolean(getAgoraSdk());
    }

    destroy() {
        if (this.engine) {
            if (this.isJoined) {
                this.leaveChannel();
            }
            this.engine.release();
            this.engine = null;
            this.isInitialized = false;
            this._notify();
        }
    }
}

export default new VoiceService();
