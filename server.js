const express = require('express');
const path = require('path');
const fs = require('fs');
const { getLeaderboard } = require('./db');
const config = require('./config');

const app = express();
const PORT = config.leaderboard.port;
const HTML_PATH = path.resolve(__dirname, 'public', 'leaderboard.html');

app.get('/api/leaderboard', function (req, res) {
  try {
    var data = getLeaderboard(config.guildId, 50);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve leaderboard page by reading the file directly
app.get('/leaderboard', function (req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(fs.readFileSync(HTML_PATH, 'utf8'));
});

app.get('/', function (req, res) {
  res.redirect('/leaderboard');
});

function startServer() {
  app.listen(PORT, function () {
    console.log('[Level Web] Leaderboard running at http://localhost:' + PORT + '/leaderboard');
  });
}

module.exports = { startServer };
