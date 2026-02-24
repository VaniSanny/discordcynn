const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rules')
        .setDescription('Postet das offizielle Server-Regelwerk inklusive Akzeptieren-Button.'),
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

        const payload = {
            "content": "",
            "tts": false,
            "embeds": [],
            "components": [
                {
                    "id": 1,
                    "type": 12,
                    "items": [{ "id": 2, "media": { "url": config.images.rulesBanner } }]
                },
                { "id": 3, "type": 14, "spacing": 1, "divider": true },
                {
                    "id": 4,
                    "type": 10,
                    "content": "# 🐉 Kodex des Drachenhorts\nWillkommen in CynNyaas Hort! Damit das Feuer der Gemeinschaft hell brennt und keine unnötigen Kämpfe ausbrechen, bitten wir jeden Bewohner, diese Schuppenregeln zu achten.\n\n## 🐾 1. Glanz & Ehre (Respekt)\nBehandle jeden Wyrmling mit Respekt. Beleidigungen, Diskriminierung oder Hetze führen dazu, dass du aus dem Hort verbannt wirst. Wir pflegen einen freundlichen Umgang – Fauchen ist okay, aber lass die Krallen eingefahren!\n\n## 🐱 2. Tarnung & Identität\nWähle einen Namen und ein Profilbild, das eines Drachenhort-Bewohners würdig ist.\n\n## 🧶 3. Hort-Disziplin (Chat)\nVermeide sinnloses Gebrüll (Spam/Caps). Nutze die Kanäle für ihren Zweck.\n\n## 🔞 4. Jugendfreies Revier (SFW)\nIn diesem Hort herrschen Ordnung und Anstand. Keine unzüchtigen Inhalte.\n\n## 🛡️ 5. Der Wille der Ältesten\nDer Wille der Drachenwächter <@&1385330471654920424> und der Ältesten <@&1473253762138247351> ist absolut. Ihr Urteil im Hort ist Gesetz für alle Ewigkeit."
                },
                {
                    "id": 5,
                    "type": 1,
                    "components": [
                        {
                            "id": 6,
                            "type": 2,
                            "style": 3,
                            "label": "Kodex akzeptieren",
                            "custom_id": "accept_rules",
                            "emoji": {
                                "id": config.emojis.workTired.id,
                                "name": config.emojis.workTired.name,
                                "animated": config.emojis.workTired.animated
                            }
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
            // Deploy raw webhook
            webhook = await interaction.channel.createWebhook({
                name: 'VaniBot Rules Deployer',
                avatar: interaction.client.user.displayAvatarURL()
            });

            // Post the components v2 payload directly via REST
            const axios = require('axios');
            await axios.post(webhook.url + '?wait=true', payload);

            await interaction.editReply({ content: '✅ Regelwerk im V2 Design erfolgreich gepostet.' });
        } catch (error) {
            const errorMsg = error?.response?.data ? JSON.stringify(error.response.data) : error.message;
            console.error('[Rules Command] Failed to post rules webhook:', errorMsg);
            await interaction.editReply({ content: `❌ Fehler beim Posten des Regelwerks.\nDetails: \`${errorMsg}\`` });
        } finally {
            if (webhook) await webhook.delete().catch(() => { });
        }
    },
};
