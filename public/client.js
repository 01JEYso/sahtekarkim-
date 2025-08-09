const socket = io();

// Ekranlar
const screens = {
    lobby: document.getElementById('lobby-screen'),
    game: document.getElementById('game-screen'),
    results: document.getElementById('results-screen')
};

// Lobi Elemanları
const playerNameInput = document.getElementById('player-name-input');
const createRoomBtn = document.getElementById('create-room-btn');
const joinRoomBtn = document.getElementById('join-room-btn');
const roomCodeInput = document.getElementById('room-code-input');

// Oyun Elemanları
const roomCodeDisplay = document.getElementById('room-code-display');
const myCelebrity = document.getElementById('my-celebrity');
const gameStatus = document.getElementById('game-status');
const playerGridContainer = document.getElementById('player-grid-container');

// Sonuç Elemanları
const resultTitle = document.getElementById('result-title');
const resultDetails = document.getElementById('result-details');
const returnToLobbyBtn = document.getElementById('return-to-lobby-btn');

let currentRoomId = null;
let myPlayerId = null;

// --- Helper Fonksiyonlar ---
const switchScreen = (screenName) => {
    Object.values(screens).forEach(screen => screen.classList.remove('active'));
    screens[screenName].classList.add('active');
};

const updateGameView = (game) => {
    if (!game) return;
    roomCodeDisplay.innerText = currentRoomId;
    playerGridContainer.innerHTML = '';

    const amIRoomOwner = game.players.length > 0 && game.players[0].id === myPlayerId;

    game.players.forEach(player => {
        const playerCard = document.createElement('div');
        playerCard.className = 'player-card';
        playerCard.innerText = player.name;
        
        if (game.gameState === 'playing' && player.id !== myPlayerId) {
            const voteBtn = document.createElement('button');
            voteBtn.innerText = 'Oyla';
            voteBtn.dataset.playerId = player.id;
            voteBtn.onclick = () => {
                socket.emit('playerVote', { roomId: currentRoomId, votedPlayerId: player.id });
            };
            playerCard.appendChild(voteBtn);
        }
        playerGridContainer.appendChild(playerCard);
    });
    
    if (amIRoomOwner && game.gameState === 'lobby') {
        const startBtn = document.createElement('button');
        startBtn.innerText = 'Oyunu Başlat';
        startBtn.disabled = game.players.length < 3;
        startBtn.onclick = () => socket.emit('startGame', currentRoomId);
        playerGridContainer.appendChild(startBtn);
    }
};

// --- Buton Olayları ---
createRoomBtn.addEventListener('click', () => {
    const playerName = playerNameInput.value.trim();
    if (playerName) socket.emit('createRoom', { playerName });
});

joinRoomBtn.addEventListener('click', () => {
    const playerName = playerNameInput.value.trim();
    const roomId = roomCodeInput.value.trim();
    if (playerName && roomId) socket.emit('joinRoom', { roomId, playerName });
});

returnToLobbyBtn.addEventListener('click', () => window.location.reload());

// --- Socket.IO Olayları ---
socket.on('connect', () => {
    myPlayerId = socket.id;
});

socket.on('roomCreated', (roomId) => {
    currentRoomId = roomId;
    switchScreen('game');
});

socket.on('joinedRoom', (roomId) => {
    currentRoomId = roomId;
    switchScreen('game');
});

socket.on('updateGameData', updateGameView);

socket.on('gameStarted', (data) => {
    myCelebrity.innerText = data.celebrity;
    gameStatus.innerText = 'Oylama başladı! Farklı ünlüye sahip olduğunu düşündüğünüz kişiye oy verin.';
});

socket.on('playerVoted', (voterId) => {
    if (voterId === myPlayerId) {
        gameStatus.innerText = 'Oyunu kullandın, sonuçlar bekleniyor...';
        document.querySelectorAll('.player-card button').forEach(btn => btn.disabled = true);
    }
});

socket.on('gameEnd', (result) => {
    const [majorityCeleb, minorityCeleb] = result.celebrityPair;
    let title = '';
    let details = '';

    switch(result.outcome) {
        case 'majority_win':
            title = 'ÇOĞUNLUK KAZANDI!';
            details = `Farklı ünlüye sahip olan <b>${result.votedPlayer.name}</b> başarıyla bulundu!`;
            break;
        case 'minority_win':
            title = 'SAHTEKAR KAZANDI!';
            details = `Yanlışlıkla <b>${result.votedPlayer.name}</b> seçildi. Gerçek sahtekar <b>${result.minorityPlayer.name}</b> idi!`;
            break;
        case 'tie':
            title = 'BERABERE!';
            details = `Oylama berabere bittiği için sahtekar oyuncu <b>(${result.minorityPlayer.name})</b> kaçmayı başardı!`;
            break;
    }
    
    resultTitle.innerText = title;
    resultDetails.innerHTML = `${details}<br><br>Çoğunluk Ünlüsü: <b>${majorityCeleb}</b><br>Azınlık Ünlüsü: <b>${minorityCeleb}</b>`;
    switchScreen('results');
});

socket.on('gameCancelled', (message) => {
    alert(message);
    window.location.reload();
});

socket.on('errorMessage', (message) => {
    alert(message);
});