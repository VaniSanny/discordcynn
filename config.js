require('dotenv').config();
const path = require('path');

/**
 * Zentrale Konfigurationsdatei für den Twitch-Discord-Bot.
 * Alle hardcodierten IDs, URLs und Einstellungen sind hier gebündelt.
 * Werte können via .env überschrieben werden.
 */

const config = {
    // ─── Discord Role IDs ────────────────────────────────────────
    roles: {
        admin: process.env.ADMIN_ROLE_ID || '1473253762138247351',
        management: process.env.MANAGEMENT_ROLE_ID || '1475790779074220166',
        mod: process.env.MOD_ROLE_ID || '1385330471654920424',
        friends: '1400258870106132592',
        nightCreatures: '1413577838761873489',
        subscriber: '1475896673480736859',
        follower: '1475896637649064109',
        superuser: process.env.SUPERUSER_ID || '622454645742108692',
        rulesAccepted: process.env.RULES_ACCEPTED_ROLE_ID || '1391773532223967316',
    },

    // ─── Visual Settings ────────────────────────────────────────
    colors: {
        primary: '#FF69B4', // Standard Pink
    },

    // ─── Discord Channel IDs ────────────────────────────────────
    channels: {
        suggestions: process.env.SUGGESTION_CHANNEL_ID || '1388886890870214786',
        clips: process.env.CLIPS_CHANNEL_ID || '1473249436292485130',
        announcement: process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID || '',
        welcome: process.env.WELCOME_CHANNEL_ID || '',
        rules: process.env.RULES_CHANNEL_ID || '1391762152762900501',
        vorstellung: process.env.VORSTELLUNG_CHANNEL_ID || '1473259540534263849',
        botCommands: process.env.BOT_COMMANDS_CHANNEL_ID || '1475695402018668594',
    },

    // ─── Discord Guild ──────────────────────────────────────────
    guildId: process.env.GUILD_ID || '1385328449740210298',

    // ─── Custom Emoji IDs ───────────────────────────────────────
    emojis: {
        love: { id: '1469014409761521808', name: 'Love', animated: true },
        workTired: { id: '1469017544240398448', name: 'WorkTired', animated: true },
        vanilove3: { id: '1474350343688032336', name: 'vanilove3', animated: true },
        vanidumb2: { id: '1474350555160645652', name: 'vanidumb2', animated: true },
    },

    // ─── XP / Level Roles (sorted highest → lowest) ─────────────────
    levelRoles: [
        { level: 50, roleId: '1392208937197109338', name: 'Maneki Drache', label: '🐦🔥× Maneki Drache ( LVL 50)' },
        { level: 40, roleId: '1392208734897438802', name: 'Drachenlehrling', label: '🐉 × Drachenlehrling ( LVL 40)' },
        { level: 25, roleId: '1392207864206196846', name: 'Drachenlehrling', label: '🐉 × Drachenlehrling ( LVL 25)' },
        { level: 15, roleId: '1392207611478278376', name: 'Jungdrache', label: '🐉 × Jungdrache ( LVL 15)' },
        { level: 5, roleId: '1392207210771120249', name: 'Wyrmling', label: '🐣 × Wyrmling ( LVL 5)' },
        { level: 1, roleId: '1392206608024469524', name: 'Hatchling', label: '🐣 × Hatchling ( LVL 1)' },
    ],

    // ─── XP / Level Settings ────────────────────────────────────
    xp: {
        min: parseInt(process.env.XP_MIN, 10) || 15,
        max: parseInt(process.env.XP_MAX, 10) || 40,
        cooldown: parseInt(process.env.XP_COOLDOWN, 10) || 60_000, // ms
    },

    // ─── Polling Intervals (ms) ─────────────────────────────────
    intervals: {
        twitchStatus: parseInt(process.env.TWITCH_POLL_INTERVAL, 10) || 60_000,
        twitchClips: parseInt(process.env.CLIPS_POLL_INTERVAL, 10) || 300_000,
        infoPanel: parseInt(process.env.INFO_POLL_INTERVAL, 10) || 300_000,
    },

    // ─── Clip Highlight ─────────────────────────────────────────
    clipHighlightThreshold: parseInt(process.env.CLIP_HIGHLIGHT_THRESHOLD, 10) || 5,

    // ─── Leaderboard / Web Server ───────────────────────────────
    leaderboard: {
        port: parseInt(process.env.PORT || process.env.LEADERBOARD_PORT || 3420, 10),
        get url() {
            return process.env.LEADERBOARD_URL || `http://localhost:${this.port}/leaderboard`;
        },
    },

    // ─── Image / Asset URLs ─────────────────────────────────────
    images: {
        infoPanelBanner: 'https://i.imglol.de/infocync86wcy3h.png',
        rulesBanner: 'https://i.imglol.de/rulescync28atpyq.png',
        rulesAccessory: 'https://i.imglol.de/Mailulp39e5e.png',
        suggestionThumb: 'https://i.imglol.de/love-letter27tzn29ie.png',
        twitchIcon: 'https://cdn-icons-png.flaticon.com/512/5968/5968819.png',
        acceptedIcon: 'https://cdn-icons-png.flaticon.com/512/190/190411.png',
        rejectedIcon: 'https://cdn-icons-png.flaticon.com/512/190/190406.png',
    },

    // ─── Twitch Settings ────────────────────────────────────────
    twitch: {
        clientId: process.env.TWITCH_CLIENT_ID || '',
        clientSecret: process.env.TWITCH_CLIENT_SECRET || '',
        channelName: process.env.TWITCH_CHANNEL_NAME || 'CynNyaa',
        url: process.env.TWITCH_URL || 'https://www.twitch.tv/CynNyaa',
    },

    // ─── Bot Presence Text ──────────────────────────────────────
    presence: {
        offlineActivity: 'Made by Vani.moe',
        offlineType: 'Watching',
    },

    // ─── Database ───────────────────────────────────────────────
    database: {
        path: process.env.DB_PATH || path.join(__dirname, 'levels.db'),
    },
};

module.exports = config;
