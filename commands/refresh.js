const { SlashCommandBuilder } = require('discord.js');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('refresh')
        .setDescription('Manuell das Info-Panel mit aktuellen Twitch- und Sendeplandaten aktualisieren.'),
    async execute(interaction) {
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: '❌ Nur Management & Mods können diesen Befehl nutzen.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            // checkInfoPanel is exported from index.js via the global client — 
            // instead we trigger it by emitting a custom internal event on the client
            interaction.client.emit('manualInfoRefresh');
            await interaction.editReply({ content: '🔄 Info-Panel wird aktualisiert... Dauert einen Moment!' });
        } catch (err) {
            console.error('[Refresh Command] Error:', err);
            await interaction.editReply({ content: '❌ Fehler beim Aktualisieren.' });
        }
    },
};
