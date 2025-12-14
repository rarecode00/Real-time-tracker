const express = require('express');
const app = express();
const socketIo = require('socket.io');
const path = require('path');
const http = require('http')

app.set('view engine', 'ejs');
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = socketIo(server);

const users = {};  // Store everyone's last location

io.on('connection', (socket) => {
    console.log('New user connected:', socket.id);
    
    // ✅ Send all existing users' locations to the new user
    for(let userId in users) {
        socket.emit('receive-location', {
            id: userId,
            ...users[userId]
        });
    }
    
    socket.on('location-update', (data) => {
        users[socket.id] = data;  // ✅ Save this location
        io.emit('receive-location', { id: socket.id, ...data });
    });
    
    // socket.on('disconnect', () => {
    //     delete users[socket.id];  // ✅ Clean up
    // });
});


app.get('/', (req, res) => {
    res.render('index');
});

server.listen(3000);