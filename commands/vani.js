const { SlashCommandBuilder } = require('discord.js');
const axios = require('axios');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('vani')
        .setDescription('Zeigt Vanis Social Media Links und eine Dankesnachricht.'),
    async execute(interaction) {
        await interaction.deferReply({ ephemeral: false });

        const payload = {
            "content": "",
            "tts": false,
            "embeds": [],
            "components": [
                {
                    "id": 1,
                    "type": 12,
                    "items": [
                        {
                            "id": 2,
                            "media": {
                                "url": config.images.infoPanelBanner
                            }
                        }
                    ]
                },
                { "id": 3, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 4,
                    "type": 10,
                    "content": "## ✨ Vanis Welt ✨\n\nVielen Dank für deinen Support! 💜\nHier findest du meine wichtigsten Links, um mit mir in Kontakt zu bleiben und nichts mehr zu verpassen."
                },
                {
                    "id": 5,
                    "type": 1,
                    "components": [
                        {
                            "id": 6,
                            "type": 2,
                            "style": 5,
                            "label": "Vanis Twitch",
                            "url": "https://www.twitch.tv/vanibunnyttv",
                            "emoji": { "name": "🟣" }
                        },
                        {
                            "id": 7,
                            "type": 2,
                            "style": 5,
                            "label": "Vanis Discord",
                            "url": "https://discord.gg/vani",
                            "emoji": { "name": "💬" }
                        }
                    ]
                }
            ],
            "allowed_mentions": { "parse": ["roles", "users", "everyone"] },
            "flags": 32768,
            "username": interaction.client.user.username,
            "avatar_url": interaction.client.user.displayAvatarURL()
        };

        let webhook;
        try {
            webhook = await interaction.channel.createWebhook({
                name: 'Vani Link Hub',
                avatar: interaction.client.user.displayAvatarURL()
            });

            const axios = require('axios');
            await axios.post(webhook.url + '?wait=true', payload);

            await interaction.editReply({ content: '✅ Vani-Panel erfolgreich gepostet.' });
        } catch (error) {
            const errorMsg = error?.response?.data ? JSON.stringify(error.response.data) : error.message;
            console.error('[Vani Command] Error:', errorMsg);
            await interaction.editReply({ content: `❌ Fehler beim Posten der Vani-Links.\nDetails: \`${errorMsg}\`` });
        } finally {
            if (webhook) await webhook.delete().catch(() => { });
        }
    },
};
