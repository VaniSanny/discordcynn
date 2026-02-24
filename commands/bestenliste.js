const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getLeaderboard } = require('../db');
const config = require('../config');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('bestenliste')
        .setDescription('Zeigt die Top 10 aktivsten Mitglieder nach XP.'),
    async execute(interaction) {
        await interaction.deferReply({ ephemeral: false });

        const top = getLeaderboard(interaction.guild.id, 10);

        if (!top || top.length === 0) {
            return interaction.editReply({ content: '📭 Noch keine Level-Daten vorhanden. Schreib etwas im Chat!' });
        }

        // Build the ranked lines
        const lines = top.map((user, i) => {
            const prefix = MEDALS[i] || `**${i + 1}.**`;
            return `${prefix} <@${user.user_id}> — Level \`${user.level}\` • \`${user.xp.toLocaleString('de-DE')} XP\``;
        }).join('\n');

        const embed = new EmbedBuilder()
            .setTitle('🏆 Vani\'s Bestenliste')
            .setDescription(`Die aktivsten Mitglieder des Reviers — erarbeitet durch echte Chat-Aktivität.\n\n${lines}\n\n_XP wird für Aktivität im Chat vergeben (15–40 XP pro Nachricht, 1x pro Minute)._`)
            .setColor(config.colors?.primary || '#FF69B4')
            .setTimestamp();

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setLabel('Vollständige Rangliste')
                    .setURL(config.leaderboard.url)
                    .setStyle(ButtonStyle.Link)
                    .setEmoji('📊')
            );

        await interaction.editReply({ embeds: [embed], components: [row] });
    },
};
