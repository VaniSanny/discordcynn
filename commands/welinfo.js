const { SlashCommandBuilder } = require('discord.js');
const axios = require('axios');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('welinfo')
        .setDescription('Postet die Willkommens-Informationen im V2 Design.'),
    async execute(interaction) {
        // Berechtigungsprüfung (Admin-Rolle, Management-Rolle oder Superuser)
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: '❌ Du hast keine Berechtigung, diesen Befehl auszuführen.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        // Build Payload V2 Layout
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
                                "url": "https://i.imglol.de/cynwelcome14p4irkl.png"
                            }
                        }
                    ]
                },
                { "id": 3, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 4,
                    "type": 10,
                    "content": "## 🌸 Willkommen bei CynNyaas Welt! 🌸\nHerzlich willkommen auf dem Server,– schön, dass du da bist!\n\nWir freuen uns sehr, dich in unserer Community begrüßen zu dürfen. Mach es dir gern gemütlich und fühl dich bei uns wie zu Hause."
                },
                {
                    "id": 5,
                    "type": 1,
                    "components": [
                        {
                            "id": 6,
                            "type": 2,
                            "style": 5,
                            "label": "CynNyaa auf Twitch",
                            "url": config.twitch.url,
                            "emoji": { "name": "🟣" }
                        },
                        {
                            "id": 7,
                            "type": 2,
                            "style": 5,
                            "label": "Regelwerk",
                            "url": `https://discord.com/channels/${config.guildId}/${config.channels.rules}`,
                            "emoji": { "name": "📜" }
                        },
                        {
                            "id": 8,
                            "type": 2,
                            "style": 5,
                            "label": "Website",
                            "url": "https://cynnyaa.moe",
                            "emoji": { "name": "🌐" }
                        }
                    ]
                },
                { "id": 9, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 10,
                    "type": 10,
                    "content": "# Rollen & Bedeutung\n\n## Allgemeine Rollen\n<@&1473253762138247351> - Diese Rolle besitzt nur CynNyaa\n<@&1475790779074220166> - Vani (Verwaltung von Discord & Bots)\n<@&1385330471654920424> - Das aktuelle Moderatoren Team\n<@&1413577838761873489> - Night Creatures Club (Streaming Kollegen)\n<@&1400258870106132592> - Freunde & Streaming Kollegen\n<@&1475896673480736859> - Subscriber von meinem Kanal\n<@&1475896637649064109> - Follower vom Kanal\n\n## Level System\n<@&1392206608024469524> - Keine Speziellen Berechtigungen\n<@&1392207210771120249> - Bilder/Gifs dürfen nun gepostet werden\n<@&1392207611478278376> - Zugriff auf den Subscriber Channel\n<@&1392207864206196846> - Zugriff auf den Live Channel (Join Permission)\n<@&1392208734897438802> - Exklusiver Rang für treue Mitglieder\n<@&1392208937197109338> - VIP auf dem Channel"
                },
                {
                    "id": 11,
                    "type": 1,
                    "components": [
                        {
                            "id": 12,
                            "type": 2,
                            "style": 5,
                            "label": "CynNyaa Subscriben",
                            "url": "https://www.twitch.tv/subs/CynNyaa",
                            "emoji": { "name": "⭐" }
                        }
                    ]
                }
            ],
            "flags": 32768,
            "username": interaction.client.user.username,
            "avatar_url": interaction.client.user.displayAvatarURL()
        };

        try {
            // Webhook im aktuellen Kanal erstellen
            const webhook = await interaction.channel.createWebhook({
                name: 'VaniBot Manager',
                avatar: interaction.client.user.displayAvatarURL()
            });

            // Payload direkt via axios an den Webhook senden
            await axios.post(webhook.url + '?wait=true', payload);

            // Webhook wieder löschen
            await webhook.delete();

            await interaction.editReply({ content: '✅ Willkommens-Informationen (V2) erfolgreich gepostet.' });
        } catch (error) {
            console.error('[Welinfo Command] Error:', error?.response?.data || error.message);
            await interaction.editReply({ content: '❌ Fehler beim Posten der Informationen (V2 API Limit).' });
        }
    },
};
