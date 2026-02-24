const { SlashCommandBuilder } = require('discord.js');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const TwitchAPI = require('../twitch');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('info')
        .setDescription('Postet den dynamischen V2 Info-Panel für Twitch Statistiken und Server-Infos.'),
    async execute(interaction) {

        // Only allow the specific Admin role or Superuser
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: '❌ Du hast keine Berechtigung, diesen Befehl auszuführen.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        // Initialize Twitch to get initial stats
        const twitchClient = new TwitchAPI(config.twitch.clientId, config.twitch.clientSecret);
        const channelName = config.twitch.channelName;

        // Fetch all data in parallel for speed
        const user = await twitchClient.getUser(channelName);
        let followerCount = 'Unbekannt';
        let lastStreamDate = 'Unbekannt';
        let scheduleText = '_Derzeit sind keine geplanten Streams eingetragen._';

        if (user) {
            const [followers, lastDate, scheduleData] = await Promise.all([
                twitchClient.getChannelFollowersCount(user.id),
                twitchClient.getLastStreamDate(user.id),
                twitchClient.getChannelSchedule(user.id)
            ]);

            followerCount = (followers || 0).toLocaleString('de-DE');
            lastStreamDate = lastDate || 'Unbekannt';

            if (scheduleData && scheduleData.segments) {
                const upcoming = scheduleData.segments.slice(0, 5).map(seg => {
                    const date = new Date(seg.start_time).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
                    const time = new Date(seg.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
                    return `* **${date} (${time} Uhr)** - ${seg.title || 'Stream'}`;
                }).join('\n');
                if (upcoming.length > 0) scheduleText = upcoming;
            }
        }

        // Resolve role members by username — BUT only if members are already cached (avoids hanging)
        let modMentions = `<@&${config.roles.mod}>`;
        let adminMentions = `<@&${config.roles.admin}>`;

        try {
            // Use a timeout of 3s so we never block indefinitely
            await Promise.race([
                interaction.guild.members.fetch(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
            ]);

            const modMembers = interaction.guild.roles.cache.get(config.roles.mod)?.members;
            if (modMembers && modMembers.size > 0) {
                modMentions = modMembers
                    .filter(m => m.id !== '1231446057561358407')
                    .map(m => `<@${m.id}>`).join(', ');
            }

            const adminMembers = interaction.guild.roles.cache.get(config.roles.admin)?.members;
            if (adminMembers && adminMembers.size > 0) {
                adminMentions = adminMembers
                    .filter(m => m.id !== '1231446057561358407')
                    .map(m => `<@${m.id}>`).join(', ');
            }
        } catch (err) {
            console.warn('[Info Command] members.fetch() skipped (timeout/error), using role mentions instead.');
        }

        // Build Payload V2 Layout
        const payload = {
            "content": "",
            "tts": false,
            "embeds": [],
            "components": [
                {
                    "id": 111111111,
                    "type": 12,
                    "items": [{ "id": 222222222, "media": { "url": config.images.infoPanelBanner } }]
                },
                { "id": 333333333, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 444444444, "type": 10,
                    "content": `# 🟣 Twitch Statistiken\n**Channel:** [twitch.tv/${channelName}](https://twitch.tv/${channelName})\n**Follower:** ${followerCount}\n**Letzter Stream:** ${lastStreamDate}\n\n_Die Statistiken werden alle 5 Minuten aktualisiert._`
                },
                { "id": 555555555, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 666666666, "type": 10,
                    "content": `# 📅 Sendeplan\nHier findest du die nächsten Streams aus dem Kalender!\n\n${scheduleText}\n\n_(Aktualisiert sich automatisch jeden Sonntag)_`
                },
                { "id": 777777777, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 888888888, "type": 10,
                    "content": `# 🛡️ Discord & Server Info\nIhr sucht die Kanal-Übersicht oder braucht bei Problemen die Hilfe eines Team-Mitglieds?\n\n**Aktuelle Ansprechpartner:** ${modMentions}, ${adminMentions}\n\n**Wichtige Kanäle:**`
                },
                {
                    "id": 999999999,
                    "type": 1,
                    "components": [
                        {
                            "id": 100000002,
                            "type": 2,
                            "style": 5,
                            "label": "Regelwerk",
                            "url": `https://discord.com/channels/${config.guildId}/${config.channels.rules}`,
                            "emoji": { "name": "📜" }
                        },
                        {
                            "id": 100000003,
                            "type": 2,
                            "style": 5,
                            "label": "Vorstellung",
                            "url": `https://discord.com/channels/${config.guildId}/${config.channels.vorstellung}`,
                            "emoji": { "name": "👋" }
                        },
                        {
                            "id": 100000004,
                            "type": 2,
                            "style": 5,
                            "label": "Suggestions",
                            "url": `https://discord.com/channels/${config.guildId}/${config.channels.suggestions}`,
                            "emoji": { "name": "💡" }
                        },
                        {
                            "id": 100000005,
                            "type": 2,
                            "style": 5,
                            "label": "Clips Galerie",
                            "url": `https://discord.com/channels/${config.guildId}/${config.channels.clips}`,
                            "emoji": { "name": "🎬" }
                        }
                    ]
                }
            ],
            "flags": 32768,
            "username": interaction.client.user.username,
            "avatar_url": interaction.client.user.displayAvatarURL()
        };

        try {
            // Deploy raw webhook
            const webhook = await interaction.channel.createWebhook({
                name: 'VaniBot Info Panel',
                avatar: interaction.client.user.displayAvatarURL()
            });

            // Post the components v2 payload directly via REST
            const response = await axios.post(webhook.url + '?wait=true', payload);

            // Save the details to a file so index.js can edit it via interval
            const configData = {
                channelId: interaction.channel.id,
                webhookId: webhook.id,
                webhookToken: webhook.token,
                messageId: response.data.id // Wait=true guarantees response has the message ID
            };

            const configPath = path.join(__dirname, '..', 'info_message.json');
            fs.writeFileSync(configPath, JSON.stringify(configData, null, 2));

            await interaction.editReply({ content: '✅ Info Panel erfolgreich im V2 Design aufgesetzt. Der Polling Service in index.js übernimmt nun die Live Updates!' });
        } catch (error) {
            console.error('[Info Command] Failed to post info webhook:', error?.response?.data || error.message);
            await interaction.editReply({ content: '❌ Fehler beim Posten des Info Panels (V2 API Limit).' });
        }
    },
};
