const { SlashCommandBuilder } = require('discord.js');
const { buildWelcomeCard } = require('../welcome');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('testwelcome')
        .setDescription('Testet die Willkommens-Karte (nur Mods).')
        .addUserOption(opt =>
            opt.setName('user').setDescription('Zu testender User (Standard: du selbst)').setRequired(false)
        ),
    async execute(interaction) {
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: '❌ Nur Management & Mods können diesen Befehl nutzen.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        const targetUser = interaction.options.getMember('user') || interaction.member;

        try {
            const cardBuffer = await buildWelcomeCard(targetUser);

            await interaction.channel.send({
                content: `💜 Herzlich Willkommen, <@${targetUser.id}>! Schau dir die <#${config.channels.rules}> an und genieß deinen Aufenthalt! 🐾`,
                files: [{ attachment: cardBuffer, name: 'willkommen.png' }]
            });

            await interaction.editReply({ content: '✅ Willkommens-Karte wurde gepostet!' });
        } catch (err) {
            console.error('[TestWelcome]', err.message);
            await interaction.editReply({ content: `❌ Fehler: ${err.message}` });
        }
    },
};
