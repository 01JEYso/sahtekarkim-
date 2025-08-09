const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const PORT = process.env.PORT || 3000;

const celebrityPairs = [
    ["Türkan Şoray", "Melike İpek Yalova"], ["Gülşen Bubikoğlu", "Ebru Cündübeyoğlu"], ["Filiz Akın", "Ezgi Asaroğlu"],
    ["Hale Soygazi", "Farah Zeynep Abdullah"], ["Nebahat Çehre", "Evrim Alasya"], ["Fahriye Evcen", "Demet Özdemir"],
    ["Kıvanç Tatlıtuğ", "Çağatay Ulusoy"], ["Kenan İmirzalıoğlu", "Ulaş Tuna Astepe"], ["Burak Özçivit", "Alp Navruz"],
    ["Tarkan", "Murat Boz"], ["Şener Şen", "Olgun Şimşek"], ["Cem Yılmaz", "Ata Demirer"], ["Hadise", "Ece Seçkin"],
    ["Sezen Aksu", "Sertab Erener"], ["Barış Manço", "Cem Karaca"], ["Mehmet Günsür", "Engin Altan Düzyatan"],
    ["Aslı Enver", "Burcu Biricik"], ["Hazal Kaya", "Alina Boz"], ["İbrahim Çelikkol", "Akın Akınözü"]
];

const games = {}; 

io.on('connection', (socket) => {
  socket.on('createRoom', ({ playerName }) => {
    const roomId = Math.floor(1000 + Math.random() * 9000).toString(); 
    socket.join(roomId);
    
    games[roomId] = {
      players: [{ id: socket.id, name: playerName || `Oyuncu ${socket.id.substring(0, 4)}` }],
      gameState: 'lobby',
      votes: {}
    };

    socket.emit('roomCreated', roomId);
    io.to(roomId).emit('updateGameData', games[roomId]);
  });

  socket.on('joinRoom', ({ roomId, playerName }) => {
    const game = games[roomId];
    if (game && game.gameState === 'lobby') {
      socket.join(roomId);
      game.players.push({ id: socket.id, name: playerName || `Oyuncu ${socket.id.substring(0, 4)}` });
      socket.emit('joinedRoom', roomId);
      io.to(roomId).emit('updateGameData', game);
    } else {
      socket.emit('errorMessage', 'Oda bulunamadı veya oyun zaten başlamış!');
    }
  });

  socket.on('startGame', (roomId) => {
    const game = games[roomId];
    const playerWhoStarted = game.players.find(p => p.id === socket.id);
    if (game && playerWhoStarted && game.players[0].id === socket.id && game.players.length >= 3) {
      game.gameState = 'playing';

      const randomPair = celebrityPairs[Math.floor(Math.random() * celebrityPairs.length)];
      game.celebrityPair = randomPair;
      
      const shuffledPlayers = [...game.players].sort(() => 0.5 - Math.random());
      const minorityPlayer = shuffledPlayers[0];
      game.minorityPlayerId = minorityPlayer.id;

      shuffledPlayers.forEach(player => {
        const isMinority = player.id === minorityPlayer.id;
        io.to(player.id).emit('gameStarted', { 
          celebrity: isMinority ? randomPair[1] : randomPair[0]
        });
      });

      io.to(roomId).emit('updateGameData', game);
    }
  });

  socket.on('playerVote', ({ roomId, votedPlayerId }) => {
    const game = games[roomId];
    if (!game || game.votes[socket.id]) return;

    game.votes[socket.id] = votedPlayerId;
    io.to(roomId).emit('playerVoted', socket.id);

    if (Object.keys(game.votes).length === game.players.length) {
      calculateResults(roomId);
    }
  });

  socket.on('disconnect', () => {
    let roomToUpdate = null;
    for (const roomId in games) {
      const game = games[roomId];
      const playerIndex = game.players.findIndex(player => player.id === socket.id);
      if (playerIndex !== -1) {
        game.players.splice(playerIndex, 1);
        roomToUpdate = roomId;
        
        if (game.players.length === 0) {
            delete games[roomToUpdate];
        } else if (game.gameState === 'playing' && game.players.length < 3) {
            io.to(roomToUpdate).emit('gameCancelled', 'Yeterli oyuncu kalmadığı için oyun iptal edildi.');
            delete games[roomToUpdate];
        } else {
            io.to(roomToUpdate).emit('updateGameData', game);
        }
        break;
      }
    }
  });
});

function calculateResults(roomId) {
    const game = games[roomId];
    if (!game) return;

    const voteCounts = {};
    for (const voterId in game.votes) {
        const votedId = game.votes[voterId];
        voteCounts[votedId] = (voteCounts[votedId] || 0) + 1;
    }

    let mostVotedId = null;
    let maxVotes = 0;
    Object.entries(voteCounts).forEach(([userId, count]) => {
        if (count > maxVotes) {
            maxVotes = count;
            mostVotedId = userId;
        }
    });
    
    const playersWithMaxVotes = Object.keys(voteCounts).filter(id => voteCounts[id] === maxVotes);
    const minorityPlayer = game.players.find(p => p.id === game.minorityPlayerId);
    
    let result = {};
    if (playersWithMaxVotes.length !== 1) { // Beraberlik durumu
        result = { outcome: 'tie', minorityPlayer, celebrityPair: game.celebrityPair };
    } else {
        const votedPlayer = game.players.find(p => p.id === mostVotedId);
        if (mostVotedId === game.minorityPlayerId) { // Azınlık bulundu
            result = { outcome: 'majority_win', votedPlayer, celebrityPair: game.celebrityPair };
        } else { // Yanlış kişi seçildi
            result = { outcome: 'minority_win', votedPlayer, minorityPlayer, celebrityPair: game.celebrityPair };
        }
    }

    io.to(roomId).emit('gameEnd', result);
    delete games[roomId];
}

server.listen(PORT, () => {
  console.log(`Sunucu http://localhost:${PORT} adresinde çalışıyor...`);
});