const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('twitch')
        .setDescription('Get the link to the Twitch stream!'),
    async execute(interaction) {
        // Retrieve the Twitch URL from the environment variables or use the default
        const twitchUrl = process.env.TWITCH_URL || 'https://www.twitch.tv/CynNyaa';
        await interaction.reply(`Wir streamen! Schau vorbei: ${twitchUrl}`);
    },
};
