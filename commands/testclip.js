const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const TwitchAPI = require('../twitch');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('testclip')
        .setDescription('Zieht die echten Daten für den angegebenen Clip von Twitch.'),
    async execute(interaction) {
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: '❌ Nur Management & Mods können diesen Befehl nutzen.', ephemeral: true });
        }
        const CLIPS_CHANNEL_ID = config.channels.clips;
        const clipId = 'HelplessInspiringVampireRickroll-1C9f48v8fTAhXgy6';

        await interaction.deferReply({ ephemeral: true });

        const twitchClient = new TwitchAPI(config.twitch.clientId, config.twitch.clientSecret);
        const clipData = await twitchClient.getClipById(clipId);

        if (!clipData) {
            return interaction.editReply({ content: '❌ Fehler: Konnte die Clip-Daten von Twitch nicht abrufen. Überprüfe den Clip-Link.' });
        }

        const channel = interaction.client.channels.cache.get(CLIPS_CHANNEL_ID) || await interaction.client.channels.fetch(CLIPS_CHANNEL_ID).catch(() => null);

        if (!channel) {
            return interaction.editReply({ content: `Fehler: Konnte den Kanal <#${CLIPS_CHANNEL_ID}> nicht finden.` });
        }

        const clipEmbed = new EmbedBuilder()
            .setAuthor({ name: `Neuer Twitch Clip!`, iconURL: config.images.twitchIcon })
            .setColor('#9146FF')
            .setTitle(clipData.title)
            .setURL(clipData.url)
            .setImage(clipData.thumbnail_url)
            .addFields(
                { name: 'Erstellt von', value: clipData.creator_name, inline: true },
                { name: 'Aufrufe', value: `${clipData.view_count}`, inline: true }
            )
            .setTimestamp(new Date(clipData.created_at))
            .setFooter({ text: `Clip ID: ${clipData.id} • VaniAPI` });

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setLabel('Clip anschauen')
                    .setStyle(ButtonStyle.Link)
                    .setURL(clipData.url)
            );

        try {
            const embedMessage = await channel.send({ embeds: [clipEmbed], components: [row] });

            // Auto react with love to make testing easier
            await embedMessage.react(config.emojis.love.id);

            await interaction.editReply({ content: `✅ Ein echter Test-Clip wurde erfolgreich in <#${CLIPS_CHANNEL_ID}> gepostet!` });
        } catch (err) {
            console.error('[Test Clip] Failed to send clip embed:', err);
            await interaction.editReply({ content: '❌ Fehler beim Senden des Test-Clips.' });
        }
    },
};
