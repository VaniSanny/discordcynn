const Database = require('better-sqlite3');
const config = require('./config');

const db = new Database(config.database.path);

// Initialize tables
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        user_id     TEXT PRIMARY KEY,
        guild_id    TEXT NOT NULL,
        username    TEXT NOT NULL,
        xp          INTEGER NOT NULL DEFAULT 0,
        level       INTEGER NOT NULL DEFAULT 0,
        messages    INTEGER NOT NULL DEFAULT 0,
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
`);

// XP needed to reach a given level
function xpForLevel(level) {
    return Math.floor(100 * Math.pow(level, 1.5));
}

// Total XP needed to reach a given level from 0
function totalXpForLevel(level) {
    let total = 0;
    for (let i = 1; i <= level; i++) total += xpForLevel(i);
    return total;
}

// Get or create user row
function getUser(userId, guildId, username) {
    try {
        let row = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
        if (!row) {
            db.prepare('INSERT OR IGNORE INTO users (user_id, guild_id, username) VALUES (?, ?, ?)').run(userId, guildId, username);
            row = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
        }
        return row;
    } catch (err) {
        console.error(`[DB Error] getUser for ${userId}:`, err.message);
        throw err;
    }
}

// Add XP and check for level up. Returns { leveled_up, old_level, new_level, xp, total_xp }
function addXP(userId, guildId, username, xpGain) {
    const user = getUser(userId, guildId, username);
    const newXp = user.xp + xpGain;
    const newMessages = user.messages + 1;

    // Compute new level
    let newLevel = user.level;
    while (xpForLevel(newLevel + 1) <= newXp - totalXpForLevel(newLevel)) {
        newLevel++;
    }

    db.prepare(`
        UPDATE users 
        SET xp = ?, level = ?, messages = ?, username = ?, updated_at = datetime('now')
        WHERE user_id = ? AND guild_id = ?
    `).run(newXp, newLevel, newMessages, username, userId, guildId);

    return {
        leveled_up: newLevel > user.level,
        old_level: user.level,
        new_level: newLevel,
        xp: newXp,
        total_xp: newXp
    };
}

// Get leaderboard (top N users in a guild)
function getLeaderboard(guildId, limit = 10) {
    return db.prepare(`
        SELECT user_id, username, xp, level, messages
        FROM users
        WHERE guild_id = ?
        ORDER BY xp DESC
        LIMIT ?
    `).all(guildId, limit);
}

// Get rank of a specific user
function getUserRank(userId, guildId) {
    const result = db.prepare(`
        SELECT COUNT(*) as rank 
        FROM users 
        WHERE guild_id = ? AND xp > (SELECT xp FROM users WHERE user_id = ? AND guild_id = ?)
    `).get(guildId, userId, guildId);
    return result ? result.rank + 1 : 1;
}

module.exports = { getUser, addXP, getLeaderboard, getUserRank, xpForLevel, totalXpForLevel };
