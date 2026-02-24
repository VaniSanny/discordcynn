const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const TwitchAPI = require('../twitch');
const config = require('../config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('testnotify')
        .setDescription('(Admin) Testet die Twitch Go-Live Benachrichtigung manuell mit Embeds.'),
    async execute(interaction) {
        const adminRoleId = config.roles.admin;
        const managementRoleId = config.roles.management;

        if (!interaction.member.roles.cache.has(adminRoleId) &&
            !interaction.member.roles.cache.has(managementRoleId) &&
            interaction.user.id !== config.roles.superuser) {
            return interaction.reply({ content: 'Du hast keine Berechtigung für diesen Befehl.', ephemeral: true });
        }

        const channelId = process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID;
        if (!channelId) {
            return interaction.reply({ content: 'Die DISCORD_ANNOUNCEMENT_CHANNEL_ID fehlt in der .env Datei.', ephemeral: true });
        }

        const channel = interaction.client.channels.cache.get(channelId);
        if (!channel) {
            return interaction.reply({ content: 'Der Ankündigungskanal konnte nicht gefunden werden. Bitte überprüfe die ID.', ephemeral: true });
        }

        const channelName = config.twitch.channelName;
        const twitchUrl = config.twitch.url;

        await interaction.reply({ content: 'Lade Testdaten von Twitch und sende Nachricht...', ephemeral: true });

        // Setup a temporary twitch client to fetch real user data for the test
        const twitchClient = new TwitchAPI(config.twitch.clientId, config.twitch.clientSecret);
        const userData = await twitchClient.getUser(channelName);

        let profileImageUrl = 'https://static-cdn.jtvnw.net/jtv_user_pictures/xqc-profile_image-9298dca608632101-300x300.jpeg'; // Fallback image
        let displayName = channelName;

        if (userData) {
            profileImageUrl = userData.profile_image_url;
            displayName = userData.display_name;
        }

        // --- Simulated Live Embed ---
        const liveEmbed = new EmbedBuilder()
            .setColor('#9146FF') // Twitch Purple
            .setAuthor({ name: `${displayName} ist jetzt live auf Twitch!`, iconURL: profileImageUrl, url: twitchUrl })
            .setTitle('[TEST] Mein super cooler Stream Titel')
            .setURL(twitchUrl)
            .addFields(
                { name: 'Game', value: '🎨 Art', inline: true },
                { name: 'Live seit', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true }
            )
            .setImage('https://static-cdn.jtvnw.net/previews-ttv/live_user_CynNyaa-1280x720.jpg') // Simulated preview
            .setThumbnail(profileImageUrl)
            .setTimestamp()
            .setFooter({ text: 'VaniAPI', iconURL: config.images.twitchIcon });

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setLabel('Stream anschauen!')
                    .setStyle(ButtonStyle.Link)
                    .setURL(twitchUrl)
            );

        await channel.send({ content: `Hey Leute, ${displayName} ist jetzt live!`, embeds: [liveEmbed], components: [row] });

        // --- Simulated Offline Embed ---
        const offlineEmbed = new EmbedBuilder()
            .setColor('#2F3136') // Dark Grey
            .setAuthor({ name: `${displayName} ist aktuell offline.`, iconURL: profileImageUrl, url: twitchUrl })
            .setDescription(`Der Stream ist momentan offline. Schau später wieder vorbei!`)
            .setThumbnail(profileImageUrl)
            .setTimestamp()
            .setFooter({ text: 'VaniAPI', iconURL: config.images.twitchIcon });

        await channel.send({ content: `*Test für Offline-Nachricht (wird nur gepostet, wenn du von Live auf Offline wechselst)*`, embeds: [offlineEmbed] });
    },
};
