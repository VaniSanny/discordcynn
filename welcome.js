const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const path = require('path');
const axios = require('axios');

const BG_PATH = path.join(__dirname, 'assets', 'welcome_bg.png');

// Card dimensions
const W = 900;
const H = 300;

async function buildWelcomeCard(member) {
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    // --- Background ---
    try {
        const bg = await loadImage(BG_PATH);
        ctx.drawImage(bg, 0, 0, W, H);
    } catch {
        // Fallback gradient if background missing
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, '#1a0a2e');
        grad.addColorStop(1, '#2d1b4e');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
    }

    // --- Dark overlay for better text contrast ---
    ctx.fillStyle = 'rgba(10, 5, 20, 0.45)';
    ctx.fillRect(0, 0, W, H);

    // --- Left side: avatar circle ---
    const avatarX = 120;
    const avatarY = H / 2;
    const avatarR = 80;

    // Outer glow ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarR + 6, 0, Math.PI * 2);
    const glowGrad = ctx.createRadialGradient(avatarX, avatarY, avatarR, avatarX, avatarY, avatarR + 12);
    glowGrad.addColorStop(0, 'rgba(145, 70, 255, 0.8)');
    glowGrad.addColorStop(1, 'rgba(145, 70, 255, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fill();
    ctx.restore();

    // White ring border
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Clip and draw avatar
    try {
        const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256, forceStatic: true });
        const avatarResp = await axios.get(avatarUrl, { responseType: 'arraybuffer' });
        const avatarImg = await loadImage(Buffer.from(avatarResp.data));

        ctx.save();
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatarImg, avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
        ctx.restore();
    } catch {
        // Fallback: colored circle
        ctx.save();
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
        ctx.fillStyle = '#9146ff';
        ctx.fill();
        ctx.restore();
    }

    // --- Right side: text content ---
    const textX = 240;

    // "WILLKOMMEN" small caps header
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#b088ff';
    ctx.letterSpacing = '4px';
    ctx.fillText('✦  W I L L K O M M E N  ✦', textX, H / 2 - 65);

    // Username (large)
    const displayName = member.displayName || member.user.username;
    ctx.font = 'bold 46px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(145, 70, 255, 0.8)';
    ctx.shadowBlur = 20;
    ctx.fillText(displayName.length > 18 ? displayName.slice(0, 16) + '…' : displayName, textX, H / 2 + 2);
    ctx.shadowBlur = 0;

    // Member count line
    const guild = member.guild;
    const memberCount = guild.memberCount;
    ctx.font = '18px sans-serif';
    ctx.fillStyle = 'rgba(220, 200, 255, 0.85)';
    ctx.fillText(`Du bist Mitglied #${memberCount} im Revier 🐾`, textX, H / 2 + 38);

    // Divider line
    ctx.beginPath();
    ctx.moveTo(textX, H / 2 + 55);
    ctx.lineTo(W - 40, H / 2 + 55);
    ctx.strokeStyle = 'rgba(145, 70, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Bottom tagline
    ctx.font = '14px sans-serif';
    ctx.fillStyle = 'rgba(180, 160, 220, 0.7)';
    ctx.fillText('Schau dich um und lies die Regeln • Viel Spaß! 💜', textX, H / 2 + 78);

    return canvas.toBuffer('image/png');
}

module.exports = { buildWelcomeCard };
