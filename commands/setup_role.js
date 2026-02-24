const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup_role')
        .setDescription('Konfiguriert die Server-Berechtigungen für die Level-Rollen.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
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

        const guild = interaction.guild;
        const everyone = guild.roles.everyone;

        try {
            // 1. @everyone Rechte (Global)
            // Erlauben: View, History, Commands, Connect, Speak, SendMessages, AddReactions
            // Verweigern: AttachFiles, EmbedLinks (Diese kommen bei Level 5)
            await everyone.setPermissions([
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.UseApplicationCommands,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.Speak,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.AddReactions,
                PermissionFlagsBits.UseExternalEmojis,
                PermissionFlagsBits.UseExternalStickers
            ], 'Setup Role: ensuring basic write permissions for all');

            // 2. Level 5 (Wyrmling) - Erhält zusätzlich Bilder/Links Rechte
            const wyrmlingRole = await guild.roles.fetch('1392207210771120249');
            if (wyrmlingRole) {
                await wyrmlingRole.setPermissions([
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.AddReactions,
                    PermissionFlagsBits.AttachFiles,
                    PermissionFlagsBits.EmbedLinks,
                    PermissionFlagsBits.UseExternalEmojis,
                    PermissionFlagsBits.UseExternalStickers,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.ViewChannel
                ], 'Setup Role: Level 5 image/link permissions');
            }

            let log = '✅ Server-Berechtigungen (Global) angepasst: Schreiben für alle erlaubt, Bilder erst ab Level 5.\n';

            // 4. Channel-spezifische Overrides (IDs vom User bereitgestellt)

            // Live Channel (Join Permission für LVL 25: 1473249300904411249 oder 1473408204968038523)
            // Der User hat 1473408204968038523 genannt (LIVE on Stage)
            const drachenlehrlingRole = '1392207864206196846';
            const liveChannelId = '1473408204968038523';
            const liveChannel = await guild.channels.fetch(liveChannelId).catch(() => null);

            if (liveChannel) {
                await liveChannel.permissionOverwrites.edit(everyone, { Connect: false });
                await liveChannel.permissionOverwrites.edit(drachenlehrlingRole, { Connect: true });
                log += `✅ Live Channel access (${liveChannel.name}) for Level 25 konfiguriert.\n`;
            }

            // Subscriber Channel Access (LVL 15: 1475906128788586610)
            const jungdracheRole = '1392207611478278376';
            const subChannelId = '1475906128788586610';
            const subChannel = await guild.channels.fetch(subChannelId).catch(() => null);

            if (subChannel) {
                await subChannel.permissionOverwrites.edit(everyone, { ViewChannel: false });
                await subChannel.permissionOverwrites.edit(jungdracheRole, { ViewChannel: true });
                log += `✅ Subscriber Channel access (${subChannel.name}) for Level 15 konfiguriert.\n`;
            }

            await interaction.editReply({ content: log });
        } catch (error) {
            console.error('[Setup Role] Error:', error);
            await interaction.editReply({ content: `❌ Fehler beim Setup: ${error.message}` });
        }
    },
};
