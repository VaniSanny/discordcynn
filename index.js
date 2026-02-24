const config = require('./config');
const { Client, Collection, GatewayIntentBits, REST, Routes, ActivityType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, Partials } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const TwitchAPI = require('./twitch');
const { addXP, xpForLevel, totalXpForLevel } = require('./db');
const { startServer } = require('./server');
const { buildWelcomeCard } = require('./welcome');
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions
    ],
    partials: [
        Partials.Message,
        Partials.Channel,
        Partials.Reaction
    ]
});
client.commands = new Collection();
const commandsArray = [];

const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
        commandsArray.push(command.data.toJSON());
    } else {
        console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
    }
}

// Initialize Twitch helper
const twitchClient = new TwitchAPI(config.twitch.clientId, config.twitch.clientSecret);
let isCurrentlyLive = false;
let isFirstCheck = true; // Track if this is the very first check after booting
let lastLiveDate = null; // Track the last time the stream was live
let liveMessage = null; // Store discord message for active updates

// Twitch Clips Storage
const postedClips = new Set();
let isFirstClipCheck = true;
let broadcasterIdCache = null;

// Level System: per-user XP cooldown (60s)
const xpCooldowns = new Map();

// Level role mapping: level threshold -> role ID (from screenshot)
const LEVEL_ROLES = config.levelRoles;

// Listen for manual refresh trigger from /refresh command
client.on('manualInfoRefresh', async () => {
    try {
        await checkInfoPanel();
        console.log('[Info Panel] Manual refresh completed.');
    } catch (err) {
        console.error('[Info Panel] Manual refresh error:', err);
    }
});

client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}!`);
    console.log(`Client is in ${client.guilds.cache.size} guilds:`);
    client.guilds.cache.forEach(g => console.log(` - ${g.name} (${g.id})`));
    startServer(); // Start leaderboard web server

    // Register commands directly to the specific guild
    const rest = new REST().setToken(process.env.DISCORD_TOKEN);
    try {
        console.log(`Started refreshing ${commandsArray.length} application (/) commands for guild ${config.guildId}.`);
        const data = await rest.put(
            Routes.applicationGuildCommands(client.user.id, config.guildId),
            { body: commandsArray },
        );
        console.log(`Successfully reloaded ${data.length} application (/) commands.`);
    } catch (error) {
        console.error(error);
    }

    // Level role IDs are now hardcoded in config.js for reliability.
    console.log(`[Level System] Level roles initialized: ${LEVEL_ROLES.length} roles.`);

    // Start Twitch Polling Loop
    setInterval(async () => {
        try {
            await checkTwitchStatus();
        } catch (err) {
            console.error('[Twitch Polling] Critical Uncaught Error:', err);
        }
    }, config.intervals.twitchStatus);

    setInterval(async () => {
        try {
            await checkTwitchClips();
        } catch (err) {
            console.error('[Twitch Clips] Critical Uncaught Error:', err);
        }
    }, config.intervals.twitchClips);

    setInterval(async () => {
        try {
            await checkInfoPanel();
        } catch (err) {
            console.error('[Info Panel] Critical Uncaught Error:', err);
        }
    }, config.intervals.infoPanel);

    (async () => {
        try {
            await checkTwitchStatus();
        } catch (err) {
            console.error('[Twitch Polling] Critical Uncaught Error on boot:', err);
        }

        try {
            await checkTwitchClips();
        } catch (err) {
            console.error('[Twitch Clips] Critical Uncaught Error on boot:', err);
        }

        try {
            await checkInfoPanel();
        } catch (err) {
            console.error('[Info Panel] Critical Uncaught Error on boot:', err);
        }
    })(); // Initial check
});

async function checkInfoPanel() {
    const configPath = path.join(__dirname, 'info_message.json');
    if (!fs.existsSync(configPath)) return;

    let configData;
    try {
        configData = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
        return;
    }

    const channelName = config.twitch.channelName;

    if (!broadcasterIdCache) {
        const userData = await twitchClient.getUser(channelName);
        if (userData) {
            broadcasterIdCache = userData.id;
        } else return;
    }

    // Read last stream date from disk (written by checkTwitchStatus when live)
    let lastStreamDate = 'Unbekannt';
    const lastStreamPath = path.join(__dirname, 'last_stream.json');
    if (fs.existsSync(lastStreamPath)) {
        try {
            const raw = JSON.parse(fs.readFileSync(lastStreamPath, 'utf8'));
            if (raw.started_at) {
                const ts = Math.floor(new Date(raw.started_at).getTime() / 1000);
                lastStreamDate = `<t:${ts}:R>`;
            }
        } catch { /* ignore */ }
    }

    // Check if currently live to override
    const liveStatus = await twitchClient.checkStream(config.twitch.channelName);
    if (liveStatus && liveStatus.type === 'live') {
        lastStreamDate = 'Jetzt gerade! 🔴';
    }

    const [followerCount, scheduleData] = await Promise.all([
        twitchClient.getChannelFollowersCount(broadcasterIdCache),
        twitchClient.getChannelSchedule(broadcasterIdCache)
    ]);

    let scheduleText = "_Derzeit sind keine geplanten Streams eingetragen._";
    if (scheduleData && scheduleData.segments) {
        const upcoming = scheduleData.segments.slice(0, 5).map(seg => {
            const date = new Date(seg.start_time).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
            const time = new Date(seg.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
            return `* **${date} (${time} Uhr)** - ${seg.title || 'Stream'}`;
        }).join('\n');

        if (upcoming.length > 0) scheduleText = upcoming;
        else scheduleText = "_Derzeit sind keine geplanten Streams eingetragen._";
    } else {
        scheduleText = "_Derzeit sind keine geplanten Streams eingetragen._";
    }

    let modMentions = `<@&${config.roles.mod}>`;
    let adminMentions = `<@&${config.roles.admin}>`;

    try {
        const guild = client.guilds.cache.get(config.guildId) || await client.guilds.fetch(config.guildId).catch(() => null);
        if (guild) {
            await guild.members.fetch();

            const modMembers = guild.roles.cache.get(config.roles.mod)?.members;
            if (modMembers && modMembers.size > 0) {
                modMentions = modMembers
                    .filter(m => m.id !== '1231446057561358407')
                    .map(m => `<@${m.id}>`).join(', ');
            }

            const adminMembers = guild.roles.cache.get(config.roles.admin)?.members;
            if (adminMembers && adminMembers.size > 0) {
                adminMentions = adminMembers
                    .filter(m => m.id !== '1231446057561358407')
                    .map(m => `<@${m.id}>`).join(', ');
            }
        }
    } catch (err) {
        console.error('[Info Polling] Could not fetch role members for mentions', err);
    }

    const payload = {
        "content": "",
        "tts": false,
        "embeds": [],
        "components": [
            {
                "id": 111111111,
                "type": 12,
                "items": [{ "id": 222222222, "media": { "url": config.images.infoPanelBanner } }]
            },
            { "id": 333333333, "type": 14, "spacing": 1, "divider": true },
            {
                "id": 444444444, "type": 10,
                "content": `# 🟣 Twitch Statistiken\n**Channel:** [twitch.tv/${channelName}](https://twitch.tv/${channelName})\n**Follower:** ${followerCount.toLocaleString('de-DE')}\n**Letzter Stream:** ${lastStreamDate}\n\n_Die Statistiken werden alle 5 Minuten aktualisiert._`
            },
            { "id": 555555555, "type": 14, "spacing": 1, "divider": true },
            {
                "id": 666666666, "type": 10,
                "content": `# 📅 Sendeplan\nHier findest du die nächsten Streams aus dem Kalender!\n\n${scheduleText}\n\n_(Aktualisiert sich automatisch jeden Sonntag)_`
            },
            { "id": 777777777, "type": 14, "spacing": 1, "divider": true },
            {
                "id": 888888888, "type": 10,
                "content": `# 🛡️ Discord & Server Info\nIhr sucht die Kanal-Übersicht oder braucht bei Problemen die Hilfe eines Team-Mitglieds?\n\n**Aktuelle Ansprechpartner:** ${modMentions}, ${adminMentions}\n\n**Wichtige Kanäle:**`
            },
            {
                "id": 999999999,
                "type": 1,
                "components": [
                    {
                        "id": 100000002,
                        "type": 2,
                        "style": 5,
                        "label": "Regelwerk",
                        "url": `https://discord.com/channels/${config.guildId}/${config.channels.rules}`,
                        "emoji": { "name": "📜" }
                    },
                    {
                        "id": 100000003,
                        "type": 2,
                        "style": 5,
                        "label": "Vorstellung",
                        "url": `https://discord.com/channels/${config.guildId}/${config.channels.vorstellung}`,
                        "emoji": { "name": "👋" }
                    },
                    {
                        "id": 100000004,
                        "type": 2,
                        "style": 5,
                        "label": "Suggestions",
                        "url": `https://discord.com/channels/${config.guildId}/${config.channels.suggestions}`,
                        "emoji": { "name": "💡" }
                    },
                    {
                        "id": 100000005,
                        "type": 2,
                        "style": 5,
                        "label": "Clips Galerie",
                        "url": `https://discord.com/channels/${config.guildId}/${config.channels.clips}`,
                        "emoji": { "name": "🎬" }
                    }
                ]
            }
        ],
        "flags": 32768
    };

    try {
        const axios = require('axios');
        await axios.patch(`https://discord.com/api/webhooks/${configData.webhookId}/${configData.webhookToken}/messages/${configData.messageId}`, payload);
    } catch (err) {
        console.error('[Info Panel] Error updating webhook message:', err?.response?.data || err.message);
    }
}

async function checkTwitchClips() {
    const channelName = config.twitch.channelName;

    if (!broadcasterIdCache) {
        const userData = await twitchClient.getUser(channelName);
        if (userData) {
            broadcasterIdCache = userData.id;
        } else {
            console.error('[Twitch Clips] Could not fetch broadcaster ID.');
            return;
        }
    }

    // Fetch clips from the last 24 hours to avoid old clips
    const startedAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const clips = await twitchClient.getClips(broadcasterIdCache, startedAt);

    if (!clips || clips.length === 0) {
        isFirstClipCheck = false;
        return;
    }

    // Process oldest to newest
    const reversedClips = [...clips].reverse();
    for (const clip of reversedClips) {
        if (!postedClips.has(clip.id)) {
            postedClips.add(clip.id);

            // Don't post retroactive clips on first boot/restart
            if (isFirstClipCheck) continue;

            const channel = client.channels.cache.get(config.channels.clips) || await client.channels.fetch(config.channels.clips).catch(() => null);
            if (!channel) {
                console.error('[Twitch Clips] Could not find clips channel.');
                continue;
            }

            const clipEmbed = new EmbedBuilder()
                .setAuthor({ name: `Neuer Twitch Clip!`, iconURL: config.images.twitchIcon })
                .setColor('#9146FF')
                .setTitle(clip.title)
                .setURL(clip.url)
                .setImage(clip.thumbnail_url)
                .addFields(
                    { name: 'Erstellt von', value: clip.creator_name, inline: true },
                    { name: 'Aufrufe', value: `${clip.view_count}`, inline: true }
                )
                .setTimestamp(new Date(clip.created_at))
                .setFooter({ text: `Clip ID: ${clip.id} • VaniAPI • Made by Vani` });

            const row = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder()
                        .setLabel('Clip anschauen')
                        .setStyle(ButtonStyle.Link)
                        .setURL(clip.url)
                );

            try {
                const postedMessage = await channel.send({ embeds: [clipEmbed], components: [row] });
                // Auto-react with the configured love emoji
                await postedMessage.react(config.emojis.love.id).catch(() => { });
            } catch (err) {
                console.error('[Twitch Clips] Failed to send clip embed:', err);
            }
        }
    }

    isFirstClipCheck = false;
}

async function checkTwitchStatus() {
    const channelName = config.twitch.channelName;
    console.log(`[Twitch Polling] Checking status for ${channelName}...`);

    const streamData = await twitchClient.checkStream(channelName);
    const userData = await twitchClient.getUser(channelName);

    const displayName = userData ? userData.display_name : channelName;
    const profileImageUrl = userData ? userData.profile_image_url : null;
    const twitchUrl = config.twitch.url;

    if (streamData) {
        // Update last live date every tick we are live
        lastLiveDate = streamData.started_at;
        // Persist to disk so the info panel always has the real timestamp
        try {
            fs.writeFileSync(path.join(__dirname, 'last_stream.json'), JSON.stringify({ started_at: lastLiveDate }));
        } catch (e) { /* ignore write errors */ }

        // Channel is LIVE
        if (!isCurrentlyLive || isFirstCheck) {
            isCurrentlyLive = true;
            console.log(`[Twitch Polling] ${channelName} is now LIVE! (or booting while live)`);

            // Update Presence to Streaming
            client.user.setPresence({
                activities: [{
                    name: streamData.game_name ? `mit Vani - ${streamData.game_name}` : 'mit Vani',
                    type: ActivityType.Streaming,
                    url: twitchUrl,
                    state: streamData.title || 'Streamt mit Vani auf Twitch'
                }],
                status: 'online',
            });

            // Post to announcement channel if configured
            if (config.channels.announcement) {
                let channel = client.channels.cache.get(config.channels.announcement);
                if (!channel) {
                    try {
                        channel = await client.channels.fetch(config.channels.announcement);
                    } catch (err) {
                        console.error('[Twitch Polling] Could not fetch announcement channel:', err.message);
                    }
                }
                if (channel) {
                    // Clear previous bot messages (e.g. offline embed or old live embed)
                    try {
                        const fetchedMessages = await channel.messages.fetch({ limit: 15 });
                        const botMessages = fetchedMessages.filter(m => m.author.id === client.user.id);
                        for (const [id, msg] of botMessages) {
                            await msg.delete().catch(() => { });
                        }
                    } catch (err) {
                        console.error('Failed to clear old messages:', err.message);
                    }

                    const thumbnailUrl = streamData.thumbnail_url
                        ? streamData.thumbnail_url.replace('{width}', '1280').replace('{height}', '720') + `?c=${Date.now()}`
                        : `https://static-cdn.jtvnw.net/previews-ttv/live_user_${channelName}-1280x720.jpg?c=${Date.now()}`;

                    // Create the Live Embed
                    const liveEmbed = new EmbedBuilder()
                        .setColor('#9146FF') // Twitch Purple
                        .setTitle(streamData.title || 'Live auf Twitch!')
                        .setURL(twitchUrl)
                        .addFields(
                            { name: 'Game', value: streamData.game_name || 'Just Chatting', inline: true },
                            { name: 'Live seit', value: `<t:${Math.floor(new Date(streamData.started_at).getTime() / 1000)}:R>`, inline: true }
                        )
                        // Use the dynamically generated thumbnail URL
                        .setImage(thumbnailUrl)
                        .setTimestamp()
                        .setFooter({ text: 'VaniAPI • Made by Vani', iconURL: config.images.twitchIcon });

                    if (profileImageUrl) {
                        liveEmbed.setAuthor({ name: `🔴 ${displayName} ist jetzt live auf Twitch!`, iconURL: profileImageUrl, url: twitchUrl });
                        liveEmbed.setThumbnail(profileImageUrl);
                    } else {
                        liveEmbed.setAuthor({ name: `🔴 ${displayName} ist jetzt live auf Twitch!`, url: twitchUrl });
                    }

                    const row = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setLabel('Stream anschauen!')
                                .setStyle(ButtonStyle.Link)
                                .setURL(twitchUrl)
                        );

                    liveMessage = await channel.send({ content: `Hey Leute, @everyone, **${displayName}** ist jetzt live!`, embeds: [liveEmbed], components: [row] });
                }
            }
        } else {
            // ALREADY LIVE -> Edit the existing message to force an update of the thumbnail
            if (liveMessage) {
                const thumbnailUrl = streamData.thumbnail_url
                    ? streamData.thumbnail_url.replace('{width}', '1280').replace('{height}', '720') + `?c=${Date.now()}`
                    : `https://static-cdn.jtvnw.net/previews-ttv/live_user_${channelName}-1280x720.jpg?c=${Date.now()}`;

                const updatedLiveEmbed = new EmbedBuilder()
                    .setColor('#9146FF') // Twitch Purple
                    .setTitle(streamData.title || 'Live auf Twitch!')
                    .setURL(twitchUrl)
                    .addFields(
                        { name: 'Game', value: streamData.game_name || 'Just Chatting', inline: true },
                        { name: 'Live seit', value: `<t:${Math.floor(new Date(streamData.started_at).getTime() / 1000)}:R>`, inline: true }
                    )
                    // Use the dynamically generated thumbnail URL
                    .setImage(thumbnailUrl)
                    .setTimestamp()
                    .setFooter({ text: 'VaniAPI • Made by Vani', iconURL: config.images.twitchIcon });

                if (profileImageUrl) {
                    updatedLiveEmbed.setAuthor({ name: `🔴 ${displayName} ist jetzt live auf Twitch!`, iconURL: profileImageUrl, url: twitchUrl });
                    updatedLiveEmbed.setThumbnail(profileImageUrl);
                } else {
                    updatedLiveEmbed.setAuthor({ name: `🔴 ${displayName} ist jetzt live auf Twitch!`, url: twitchUrl });
                }

                await liveMessage.edit({ embeds: [updatedLiveEmbed] }).catch(() => {
                    liveMessage = null; // If message was deleted manually, stop editing
                });
            }
        }
    } else {
        // Channel is OFFLINE
        if (isCurrentlyLive || isFirstCheck) {
            isCurrentlyLive = false;
            liveMessage = null; // Stream ended, clear live message tracking
            console.log(`[Twitch Polling] ${channelName} is now OFFLINE. (or booting while offline)`);

            // Update Presence to Online/Normal
            client.user.setPresence({
                activities: [{
                    name: config.presence.offlineActivity,
                    type: ActivityType.Watching
                }],
                status: 'online',
            });

            // Post Offline Embed
            if (config.channels.announcement) {
                let channel = client.channels.cache.get(config.channels.announcement);
                if (!channel) {
                    try {
                        channel = await client.channels.fetch(process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID);
                    } catch (err) {
                        console.error('[Twitch Polling] Could not fetch announcement channel:', err.message);
                    }
                }
                if (channel) {
                    // Clear previous bot messages (e.g. old live embed)
                    try {
                        const fetchedMessages = await channel.messages.fetch({ limit: 15 });
                        const botMessages = fetchedMessages.filter(m => m.author.id === client.user.id);
                        for (const [id, msg] of botMessages) {
                            await msg.delete().catch(() => { });
                        }
                    } catch (err) {
                        console.error('Failed to clear old messages:', err.message);
                    }

                    const offlineEmbed = new EmbedBuilder()
                        .setColor('#2F3136') // Dark Grey
                        .setDescription(`Der Stream ist momentan offline. Schau später wieder vorbei!`)
                        .setTimestamp()
                        .setFooter({ text: 'VaniAPI • Made by Vani', iconURL: config.images.twitchIcon });

                    if (profileImageUrl) {
                        offlineEmbed.setAuthor({ name: `⚪ ${displayName} ist aktuell offline.`, iconURL: profileImageUrl, url: twitchUrl });
                        offlineEmbed.setThumbnail(profileImageUrl);
                    } else {
                        offlineEmbed.setAuthor({ name: `⚪ ${displayName} ist aktuell offline.`, url: twitchUrl });
                    }

                    if (lastLiveDate) {
                        offlineEmbed.addFields({ name: 'Zuletzt Live', value: `<t:${Math.floor(new Date(lastLiveDate).getTime() / 1000)}:R>`, inline: false });
                    }

                    try {
                        await channel.send({ embeds: [offlineEmbed] });
                    } catch (err) {
                        console.error('[Twitch Polling] Error sending offline message:', err.message);
                    }
                }
            }
        }
    }

    isFirstCheck = false; // Turn off the flag after the first run is complete
}

client.on('interactionCreate', async interaction => {
    // Handle Button Clicks
    if (interaction.isButton()) {
        if (interaction.customId === 'accept_rules') {
            const rulesRoleId = config.roles.rulesAccepted;
            const member = interaction.member;

            if (!member.roles.cache.has(rulesRoleId)) {
                try {
                    await member.roles.add(rulesRoleId);
                    await interaction.reply({
                        content: `<a:${config.emojis.vanilove3.name}:${config.emojis.vanilove3.id}> Vielen Dank fürs lesen der Regeln, du hast soeben vollen Zugang zum Discord Server erhalten!`,
                        ephemeral: true
                    });
                } catch (error) {
                    console.error('[Rules Button] Failed to add role:', error);
                    await interaction.reply({
                        content: '❌ Fehler bei der Rollenvergabe. Bitte wende dich an einen Admin.',
                        ephemeral: true
                    });
                }
            } else {
                await interaction.reply({
                    content: 'Du hast die Regeln bereits akzeptiert und vollen Zugriff aufs Revier!',
                    ephemeral: true
                });
            }
        }
        return;
    }

    // Handle Slash Commands
    if (!interaction.isChatInputCommand()) return;

    console.log(`[Interaction] /${interaction.commandName} by ${interaction.user.tag} (${interaction.user.id})`);

    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) {
        console.warn(`[Interaction] Command /${interaction.commandName} not found in client.commands`);
        return;
    }

    try {
        await command.execute(interaction);
    } catch (error) {
        console.error(`[Command Error: /${interaction.commandName}]`, error);
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: 'There was an error while executing this command!', ephemeral: true });
        } else {
            await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
        }
    }
});

// --- Suggestion System ---
const SUGGESTION_CHANNEL_ID = config.channels.suggestions;
const CLIPS_CHANNEL_ID = config.channels.clips;
const ADMIN_ROLE_ID = config.roles.admin;

client.on('messageCreate', async message => {
    // Ignore bots and webhooks
    if (message.author.bot) return;

    // --- Level System: XP Grant ---
    if (message.guild) {
        const cooldownKey = `${message.guild.id}:${message.author.id}`;
        const lastXp = xpCooldowns.get(cooldownKey) || 0;
        if (Date.now() - lastXp > config.xp.cooldown) {
            xpCooldowns.set(cooldownKey, Date.now());
            const xpGain = Math.floor(Math.random() * (config.xp.max - config.xp.min + 1)) + config.xp.min;
            const result = addXP(message.author.id, message.guild.id, message.author.username, xpGain);

            if (result.leveled_up) {
                // Find the highest applicable role for the new level
                const targetRole = LEVEL_ROLES.find(r => r.level <= result.new_level && r.roleId);
                if (targetRole) {
                    const member = message.member || await message.guild.members.fetch(message.author.id).catch(() => null);
                    if (member) {
                        // Remove all other level roles, then assign the new one
                        const toRemove = LEVEL_ROLES.filter(r => r.roleId && r.roleId !== targetRole.roleId).map(r => r.roleId);
                        await member.roles.remove(toRemove).catch(() => { });
                        await member.roles.add(targetRole.roleId).catch(() => { });
                    }
                }

                // Send level-up notification
                await message.channel.send({
                    content: `🎉 <@${message.author.id}> ist auf **Level ${result.new_level}** aufgestiegen!${targetRole ? ` Du hast die Rolle **${targetRole.name}** erhalten! 🏅` : ''}`
                }).catch(() => { });
            }
        }
    }

    // Check if message is in the specific suggestion channel
    if (message.channel.id === SUGGESTION_CHANNEL_ID) {

        // Grab content before deleting
        const content = message.content;
        const attachment = message.attachments.first();
        const imageUrl = attachment ? attachment.url : null;
        const imageName = attachment ? attachment.name : null;

        // Skip empty messages (e.g. no text and no image)
        if ((!content || content.trim() === '') && !imageUrl) return;

        // Create Embed
        const suggestionEmbed = new EmbedBuilder()
            .setAuthor({
                name: `Neuer Vorschlag von ${message.author.displayName || message.author.username}`,
                iconURL: message.author.displayAvatarURL({ dynamic: true })
            })
            .setColor('#2b2d31') // Discord Dark Theme Background Color
            .setDescription(`\n${content}\n`)
            .setThumbnail(config.images.suggestionThumb)
            .setFooter({ text: `User ID: ${message.author.id} • VaniAPI • Made by Vani` })
            .setTimestamp();

        const messagePayload = { embeds: [suggestionEmbed] };

        if (imageUrl && imageName) {
            // Attach the file directly to the new message to bypass deletion
            messagePayload.files = [{ attachment: imageUrl, name: imageName }];
            suggestionEmbed.setImage(`attachment://${imageName}`);
        }

        // Send Embed
        try {
            const embedMessage = await message.channel.send(messagePayload);

            // Add Voting Reactions
            await embedMessage.react('👍');
            await embedMessage.react('👎');

            // Delete original message after the image has been safely backed up by Discord to the new message
            await message.delete().catch(err => {
                console.error('[Suggestions] Failed to delete user message:', err);
            });
        } catch (err) {
            console.error('[Suggestions] Failed to post suggestion embed:', err);
        }
    }
});

client.on('messageReactionAdd', async (reaction, user) => {
    if (user.bot) return;

    // Fetch partials
    if (reaction.partial) {
        try {
            await reaction.fetch();
        } catch (error) {
            console.error('Something went wrong when fetching the reaction: ', error);
            return;
        }
    }

    if (reaction.message.partial) {
        try {
            await reaction.message.fetch();
        } catch (error) {
            console.error('Something went wrong when fetching the message: ', error);
            return;
        }
    }

    if (reaction.message.author.id !== client.user.id || reaction.message.embeds.length === 0) return;

    if (reaction.message.channel.id === SUGGESTION_CHANNEL_ID) {
        const emojiName = reaction.emoji.name;

        // --- Admin Decision Logic ---
        if (emojiName === '✅' || emojiName === '⛔') {
            try {
                // Check if user has the admin role
                const guild = reaction.message.guild;
                const member = await guild.members.fetch(user.id);

                if (member.roles.cache.has(ADMIN_ROLE_ID)) {
                    const embed = EmbedBuilder.from(reaction.message.embeds[0]);

                    if (emojiName === '✅') {
                        embed.setColor('#57F287'); // Green

                        // Clear old fields and set the new status details
                        embed.setFields([
                            { name: '✅ Vorschlag Angenommen', value: `Angenommen am <t:${Math.floor(Date.now() / 1000)}:f>`, inline: false }
                        ]);

                        // Replace the thumbnail with a checkmark for visual status
                        embed.setThumbnail(config.images.acceptedIcon);

                    } else if (emojiName === '⛔') {
                        embed.setColor('#ED4245'); // Red

                        // Clear old fields and set the new status details
                        embed.setFields([
                            { name: '⛔ Vorschlag Abgelehnt', value: `Abgelehnt am <t:${Math.floor(Date.now() / 1000)}:f>`, inline: false }
                        ]);

                        // Replace the thumbnail with an X for visual status
                        embed.setThumbnail(config.images.rejectedIcon);
                    }

                    await reaction.message.edit({ embeds: [embed] });
                }

                // Remove the admin's reaction regardless of role status to keep it clean, if permission allows
                await reaction.users.remove(user.id).catch(() => { });

            } catch (err) {
                console.error('[Suggestions] Admin decision error:', err);
            }
            return;
        }

        // --- Voting Logic ---
        if (emojiName === '👍' || emojiName === '👎') {
            const opposingEmoji = emojiName === '👍' ? '👎' : '👍';

            // Find the opposing reaction
            const opposingReaction = reaction.message.reactions.cache.get(opposingEmoji);

            if (opposingReaction) {
                // Check if the user has already reacted with the opposing emoji
                const hasReactedOpposite = opposingReaction.users.resolve(user.id);

                if (hasReactedOpposite) {
                    // Remove the opposing reaction to enforce 1 vote per user
                    try {
                        await opposingReaction.users.remove(user.id);
                    } catch (err) {
                        console.error('[Suggestions] Failed to remove opposing reaction:', err);
                    }
                }
            }
        } else {
            // Remove random unwanted emojis added by users
            try {
                await reaction.users.remove(user.id);
            } catch (err) {
                console.error('[Suggestions] Failed to remove unauthorized reaction:', err);
            }
        }
    } else if (reaction.message.channel.id === CLIPS_CHANNEL_ID) {
        // --- Twitch Clips Highlight Logic ---
        if (reaction.emoji.id === config.emojis.love.id) {
            if (reaction.count >= config.clipHighlightThreshold) {
                const embed = EmbedBuilder.from(reaction.message.embeds[0]);
                const currentTitle = embed.data.title;

                // Highlight the clip if it isn't already highlighted
                if (!currentTitle.startsWith('🌟 HIGHLIGHT:')) {
                    embed.setColor('#FFD700'); // Gold Color
                    embed.setTitle(`🌟 HIGHLIGHT: ${currentTitle}`);

                    try {
                        await reaction.message.edit({ embeds: [embed] });
                    } catch (err) {
                        console.error('[Twitch Clips] Failed to highlight clip:', err);
                    }
                }
            }
        }
    }
});

// --- Welcome System ---
const WELCOME_CHANNEL_ID = config.channels.welcome;

client.on('guildMemberAdd', async member => {
    if (!WELCOME_CHANNEL_ID) return;
    try {
        const channel = client.channels.cache.get(WELCOME_CHANNEL_ID)
            || await client.channels.fetch(WELCOME_CHANNEL_ID).catch(() => null);
        if (!channel) return;

        const cardBuffer = await buildWelcomeCard(member);

        await channel.send({
            content: `💜 Herzlich Willkommen, <@${member.id}>! Schau dir die <#${config.channels.rules}> an und genieß deinen Aufenthalt! 🐾`,
            files: [{ attachment: cardBuffer, name: 'willkommen.png' }]
        });
        console.log(`[Welcome] Sent welcome card for ${member.user.tag}`);
    } catch (err) {
        console.error('[Welcome] Error sending welcome card:', err.message);
    }
});

client.login(process.env.DISCORD_TOKEN);

