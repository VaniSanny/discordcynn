const axios = require('axios');

class TwitchAPI {
    constructor(clientId, clientSecret) {
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.appAccessToken = null;
        this.tokenExpiresAt = 0;
    }

    async getAccessToken() {
        if (this.appAccessToken && Date.now() < this.tokenExpiresAt) {
            return this.appAccessToken;
        }

        try {
            const response = await axios.post('https://id.twitch.tv/oauth2/token', {
                client_id: this.clientId,
                client_secret: this.clientSecret,
                grant_type: 'client_credentials'
            });

            this.appAccessToken = response.data.access_token;
            // Subtract 5 minutes from expiry for safety margin
            this.tokenExpiresAt = Date.now() + ((response.data.expires_in - 300) * 1000);
            console.log('[Twitch API] App Access Token refreshed.');
            return this.appAccessToken;
        } catch (error) {
            console.error('[Twitch API] Error getting access token:', error?.response?.data || error.message);
            return null;
        }
    }

    async checkStream(channelName) {
        const token = await this.getAccessToken();
        if (!token) return null;

        try {
            const response = await axios.get('https://api.twitch.tv/helix/streams', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    user_login: channelName
                }
            });

            const streams = response.data.data;
            if (streams && streams.length > 0) {
                return streams[0]; // Channel is live, return stream data
            } else {
                return null; // Channel is offline
            }
        } catch (error) {
            console.error('[Twitch API] Error checking stream status:', error?.response?.data || error.message);
            return null;
        }
    }

    async getUser(channelName) {
        const token = await this.getAccessToken();
        if (!token) return null;

        try {
            const response = await axios.get('https://api.twitch.tv/helix/users', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    login: channelName
                }
            });

            const users = response.data.data;
            if (users && users.length > 0) {
                return users[0]; // Return user profile data (like display_name, profile_image_url)
            } else {
                return null;
            }
        } catch (error) {
            console.error('[Twitch API] Error fetching user profile:', error?.response?.data || error.message);
            return null;
        }
    }

    async getClips(broadcasterId, startedAt = null) {
        const token = await this.getAccessToken();
        if (!token) return [];

        try {
            const params = {
                broadcaster_id: broadcasterId,
                first: 20 // Fetch up to 20 recent clips
            };

            if (startedAt) {
                params.started_at = startedAt;
            }

            const response = await axios.get('https://api.twitch.tv/helix/clips', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: params
            });

            return response.data.data || [];
        } catch (error) {
            console.error('[Twitch API] Error fetching clips:', error?.response?.data || error.message);
            return [];
        }
    }

    async getClipById(clipId) {
        const token = await this.getAccessToken();
        if (!token) return null;

        try {
            const response = await axios.get('https://api.twitch.tv/helix/clips', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    id: clipId
                }
            });

            const clips = response.data.data;
            if (clips && clips.length > 0) {
                return clips[0];
            } else {
                return null;
            }
        } catch (error) {
            console.error('[Twitch API] Error fetching specific clip:', error?.response?.data || error.message);
            return null;
        }
    }

    async getLastStreamDate(userId) {
        const token = await this.getAccessToken();
        if (!token) return 'Unbekannt';

        try {
            // 1) Check if live right now
            const liveResponse = await axios.get('https://api.twitch.tv/helix/streams', {
                headers: { 'Client-ID': this.clientId, 'Authorization': `Bearer ${token}` },
                params: { user_id: userId }
            });

            if (liveResponse.data.data && liveResponse.data.data.length > 0) {
                return 'Jetzt gerade! 🔴';
            }

            // 2) Try VODs (only works if "Store past broadcasts" is enabled on Twitch)
            const videoResponse = await axios.get('https://api.twitch.tv/helix/videos', {
                headers: { 'Client-ID': this.clientId, 'Authorization': `Bearer ${token}` },
                params: { user_id: userId, type: 'archive', first: 1 }
            });

            if (videoResponse.data.data && videoResponse.data.data.length > 0) {
                const date = new Date(videoResponse.data.data[0].created_at);
                return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
            }

            // 3) Fall back to most recent clip date as proxy for "last live"
            const clipResponse = await axios.get('https://api.twitch.tv/helix/clips', {
                headers: { 'Client-ID': this.clientId, 'Authorization': `Bearer ${token}` },
                params: { broadcaster_id: userId, first: 1 }
            });

            if (clipResponse.data.data && clipResponse.data.data.length > 0) {
                const date = new Date(clipResponse.data.data[0].created_at);
                return `~${date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })} (aus Clip)`;
            }

            return 'Unbekannt';
        } catch (error) {
            console.error('[Twitch API] Error fetching last stream date:', error?.response?.data || error.message);
            return 'Unbekannt';
        }
    }
    async getChannelFollowersCount(broadcasterId) {
        const token = await this.getAccessToken();
        if (!token) return 0;

        try {
            const response = await axios.get('https://api.twitch.tv/helix/channels/followers', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    broadcaster_id: broadcasterId
                }
            });

            // Even without user token, the API returns the "total" under response.data.total
            return response.data.total || 0;
        } catch (error) {
            console.error('[Twitch API] Error fetching followers count:', error?.response?.data || error.message);
            return 0;
        }
    }

    async getChannelSchedule(broadcasterId) {
        const token = await this.getAccessToken();
        if (!token) return null;

        try {
            const response = await axios.get('https://api.twitch.tv/helix/schedule', {
                headers: {
                    'Client-ID': this.clientId,
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    broadcaster_id: broadcasterId
                }
            });

            return response.data.data || null;
        } catch (error) {
            // Schedule might be empty/404 if not set up
            if (error?.response?.status === 404) {
                return null;
            }
            console.error('[Twitch API] Error fetching channel schedule:', error?.response?.data || error.message);
            return null;
        }
    }
}

module.exports = TwitchAPI;
