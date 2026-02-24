const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getUser, getUserRank, xpForLevel, totalXpForLevel } = require('../db');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('level')
        .setDescription('Zeigt dein aktuelles Level und deine XP an.')
        .addUserOption(opt => opt.setName('user').setDescription('Ein anderer User').setRequired(false)),
    async execute(interaction) {
        await interaction.deferReply({ ephemeral: false });

        const target = interaction.options.getUser('user') || interaction.user;
        const member = interaction.options.getMember('user') || interaction.member;
        const displayName = member?.displayName || target.username;

        const userData = getUser(target.id, interaction.guild.id, target.username);
        const rank = getUserRank(target.id, interaction.guild.id);

        const currentLevel = userData.level;
        const currentXp = userData.xp;
        const xpBase = totalXpForLevel(currentLevel);
        const xpNeededForNext = xpForLevel(currentLevel + 1);
        const xpIntoLevel = currentXp - xpBase;
        const pct = Math.min(100, Math.floor((xpIntoLevel / xpNeededForNext) * 100));

        // Visual XP bar (20 blocks)
        const filled = Math.floor(pct / 5);
        const bar = '█'.repeat(filled) + '░'.repeat(20 - filled);

        // Determine level role label
        const currentRole = config.levelRoles.map(r => ({ level: r.level, name: r.label })).find(r => currentLevel >= r.level) || { name: 'Neuankömmling' };

        const embed = new EmbedBuilder()
            .setAuthor({ name: `${displayName}'s Profil`, iconURL: target.displayAvatarURL() })
            .setTitle(`🏅 Level ${currentLevel}`)
            .setDescription(`> **Rang:** \`#${rank}\`  •  **Titel:** ${currentRole.name}\n\n\`\`\`\n${bar}  ${pct}%\n\`\`\`\n**${xpIntoLevel.toLocaleString('de-DE')} / ${xpNeededForNext.toLocaleString('de-DE')} XP** bis zum nächsten Level.`)
            .addFields(
                { name: '📊 Statistiken', value: `> **Gesamt XP:** \`${currentXp.toLocaleString('de-DE')}\`\n> **Nachrichten:** \`${userData.messages.toLocaleString('de-DE')}\`\n> **Level:** \`${currentLevel}\``, inline: false }
            )
            .setColor(config.colors?.primary || '#FF69B4')
            .setThumbnail(target.displayAvatarURL());

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setLabel('Bestenliste ansehen')
                    .setURL(config.leaderboard.url)
                    .setStyle(ButtonStyle.Link)
                    .setEmoji('🏆')
            );

        await interaction.editReply({ embeds: [embed], components: [row] });
    },
};
