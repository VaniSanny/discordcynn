const { Client, GatewayIntentBits } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}`);
    try {
        const guild = await client.guilds.fetch(process.env.GUILD_ID);
        const channels = await guild.channels.fetch();

        for (const [id, channel] of channels) {
            if (channel.fetchWebhooks) {
                const webhooks = await channel.fetchWebhooks();
                console.log(`Checking Channel ${channel.name} (${id}) - Found ${webhooks.size} webhooks`);
                for (const [whId, webhook] of webhooks) {
                    console.log(`Deleting hook: ${webhook.name}`);
                    await webhook.delete().catch(err => console.log(`Failed to delete ${webhook.name}: ${err.message}`));
                }
            }
        }
        console.log('Cleanup complete.');
        process.exit(0);
    } catch (error) {
        console.error('Cleanup failed:', error);
        process.exit(1);
    }
});

client.login(process.env.DISCORD_TOKEN);
